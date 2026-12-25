import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
  HttpException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { createHash, randomUUID } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import {
  PrismaService,
  verifyTotp,
  evaluatePasswordPolicy,
  normalizePasswordPolicy,
  describePasswordPolicy,
  type ResolvedPasswordPolicy,
} from '@pssms/shared';
import { AuthUser } from '@pssms/shared';
import {
  AuthUserProfileDto,
  ChangePasswordDto,
  LoginDto,
  LoginResponseDto,
  RedeemPasswordOtpDto,
} from '../presentation/dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  // Review 2026-11-25 (HIGH): in-memory login lockout. Prod runs a single
  // core-api instance, so one map covers all attempts; a restart clears it,
  // which only briefly loosens the lock — acceptable for online guessing.
  private static readonly LOCKOUT_THRESHOLD = 5;
  private static readonly FAILURE_WINDOW_MS = 15 * 60_000;
  private static readonly LOCKOUT_MS = 15 * 60_000;
  private readonly failedLogins = new Map<
    string,
    { count: number; firstAt: number; lockedUntil?: number }
  >();

  private assertNotLocked(emailKey: string): void {
    const entry = this.failedLogins.get(emailKey);
    if (!entry?.lockedUntil) return;
    if (entry.lockedUntil > Date.now()) {
      throw new HttpException(
        {
          error: 'RATE_LIMITED',
          message: 'Too many failed login attempts — try again later',
        },
        429,
      );
    }
    this.failedLogins.delete(emailKey);
  }

  private recordFailure(emailKey: string): void {
    if (this.failedLogins.size > 50_000) this.failedLogins.clear();
    const now = Date.now();
    const entry = this.failedLogins.get(emailKey);
    if (!entry || now - entry.firstAt > AuthService.FAILURE_WINDOW_MS) {
      this.failedLogins.set(emailKey, { count: 1, firstAt: now });
      return;
    }
    entry.count += 1;
    if (entry.count >= AuthService.LOCKOUT_THRESHOLD) {
      entry.lockedUntil = now + AuthService.LOCKOUT_MS;
    }
  }

  private recordSuccess(emailKey: string): void {
    this.failedLogins.delete(emailKey);
  }

  async login(
    dto: LoginDto,
    meta?: { ip?: string; userAgent?: string },
  ): Promise<LoginResponseDto> {
    const emailKey = dto.email.toLowerCase();
    this.assertNotLocked(emailKey);
    const user = await this.prisma.user.findUnique({
      where: { email: emailKey },
      include: {
        roles: {
          include: {
            role: {
              include: {
                permissions: { include: { permission: true } },
              },
            },
          },
        },
        branchAccess: true,
        siteAccess: true,
      },
    });

    const fail = async () => {
      this.recordFailure(emailKey);
      if (user) {
        await this.prisma.loginHistory.create({
          data: {
            userId: user.id,
            ipAddress: meta?.ip,
            userAgent: meta?.userAgent,
            success: false,
          },
        });
      }
      throw new UnauthorizedException({
        error: 'UNAUTHORIZED',
        message: 'Invalid email or password',
      });
    };

    if (!user || !user.isActive) {
      await fail();
    }

    const valid = await bcrypt.compare(dto.password, user!.passwordHash);
    if (!valid) {
      await fail();
    }

    if (user!.mfaEnabled) {
      if (!dto.mfaCode) {
        throw new UnauthorizedException({
          error: 'MFA_REQUIRED',
          message: 'Multi-factor authentication code is required',
        });
      }
      if (!user!.mfaSecret || !verifyTotp(user!.mfaSecret, dto.mfaCode)) {
        this.recordFailure(emailKey);
        await this.prisma.loginHistory.create({
          data: {
            userId: user!.id,
            ipAddress: meta?.ip,
            userAgent: meta?.userAgent,
            success: false,
          },
        });
        throw new UnauthorizedException({
          error: 'MFA_INVALID_CODE',
          message: 'Invalid authentication code',
        });
      }
    }

    const profile = await this.toProfile(user!);
    this.recordSuccess(emailKey);
    const tokens = await this.issueTokens(profile, meta);

    await this.prisma.$transaction([
      this.prisma.loginHistory.create({
        data: {
          userId: user!.id,
          ipAddress: meta?.ip,
          userAgent: meta?.userAgent,
          success: true,
        },
      }),
      this.prisma.user.update({
        where: { id: user!.id },
        data: { lastLoginAt: new Date() },
      }),
    ]);

    return { tokens, user: profile };
  }

  /** M5-K — resolved org password policy for the authenticated user. */
  async getPasswordPolicy(
    actor: AuthUser,
  ): Promise<ResolvedPasswordPolicy & { summary: string }> {
    const org = await this.prisma.organization.findUnique({
      where: { id: actor.organizationId },
      select: { passwordPolicy: true },
    });
    const policy = normalizePasswordPolicy(org?.passwordPolicy);
    return { ...policy, summary: describePasswordPolicy(policy) };
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    meta?: { ip?: string; userAgent?: string },
  ): Promise<LoginResponseDto> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) {
      throw new ForbiddenException('User inactive or not found');
    }

    const currentOk = await bcrypt.compare(
      dto.currentPassword,
      user.passwordHash,
    );
    if (!currentOk) {
      throw new UnauthorizedException({
        error: 'UNAUTHORIZED',
        message: 'Current password is incorrect',
      });
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException({
        error: 'SAME_PASSWORD',
        message: 'New password must be different from the current password',
      });
    }

    const org = await this.prisma.organization.findUnique({
      where: { id: user.organizationId },
      select: { passwordPolicy: true },
    });
    const policy = normalizePasswordPolicy(org?.passwordPolicy);
    const policyFailures = evaluatePasswordPolicy(dto.newPassword, policy);
    if (policyFailures.length > 0) {
      throw new BadRequestException({
        error: 'WEAK_PASSWORD',
        message: `Password must contain ${policyFailures.join(', ')}`,
      });
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash, mustChangePassword: false },
    });

    // Review 2026-11-25 (HIGH): a password change kills every live refresh
    // session — stolen tokens stop working immediately — before new ones mint.
    await this.revokeAllForUser(userId, 'password_change');

    const profile = await this.loadProfile(userId);
    const tokens = await this.issueTokens(profile, meta);
    return { tokens, user: profile };
  }

  /**
   * Lost-password recovery. The user presents an OTP issued by super admin
   * or admin, then chooses a new password. The response never reveals whether
   * the email exists. MFA stays in place; the next login still asks for it.
   */
  async redeemPasswordResetOtp(
    dto: RedeemPasswordOtpDto,
  ): Promise<{ reset: true }> {
    const invalid = () =>
      new UnauthorizedException({
        error: 'INVALID_OTP',
        message: 'Invalid email or OTP',
      });

    const email = dto.email.trim().toLowerCase();
    const otp = dto.otp.trim();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive) throw invalid();

    const challenge = await this.prisma.passwordResetOtp.findFirst({
      where: {
        userId: user.id,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge || challenge.attemptCount >= 5) throw invalid();

    const matches = await bcrypt.compare(otp, challenge.codeHash);
    if (!matches) {
      const attempts = challenge.attemptCount + 1;
      await this.prisma.passwordResetOtp.update({
        where: { id: challenge.id },
        data: {
          attemptCount: attempts,
          ...(attempts >= 5 ? { consumedAt: new Date() } : {}),
        },
      });
      throw invalid();
    }

    const org = await this.prisma.organization.findUnique({
      where: { id: user.organizationId },
      select: { passwordPolicy: true },
    });
    const policy = normalizePasswordPolicy(org?.passwordPolicy);
    const policyFailures = evaluatePasswordPolicy(dto.newPassword, policy);
    if (policyFailures.length > 0) {
      throw new BadRequestException({
        error: 'WEAK_PASSWORD',
        message: `Password must contain ${policyFailures.join(', ')}`,
      });
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash, mustChangePassword: false },
      }),
      this.prisma.passwordResetOtp.update({
        where: { id: challenge.id },
        data: { consumedAt: new Date() },
      }),
      this.prisma.passwordResetOtp.updateMany({
        where: { userId: user.id, consumedAt: null, id: { not: challenge.id } },
        data: { consumedAt: new Date() },
      }),
    ]);
    await this.revokeAllForUser(user.id, 'password_change');
    return { reset: true };
  }

  /**
   * Review 2026-11-25 (HIGH): stateful refresh with rotation + reuse detection.
   * Every refresh consumes the presented token (revoked 'rotated') and mints a
   * new one in the same family. Presenting an already-consumed token is theft
   * evidence: the whole family is revoked and every device must re-login.
   */
  async refresh(
    refreshToken: string,
    meta?: { ip?: string; userAgent?: string },
  ): Promise<LoginResponseDto['tokens']> {
    let payload: { sub: string; typ?: string };
    try {
      payload = await this.jwt.verifyAsync(refreshToken, {
        secret: this.config.get<string>('JWT_SECRET'),
      });
    } catch {
      throw new UnauthorizedException({
        error: 'UNAUTHORIZED',
        message: 'Invalid or expired refresh token',
      });
    }
    if (payload.typ !== 'refresh') {
      throw new UnauthorizedException({
        error: 'UNAUTHORIZED',
        message: 'Invalid or expired refresh token',
      });
    }

    const session = await this.prisma.refreshSession.findUnique({
      where: { tokenHash: this.hashToken(refreshToken) },
    });
    if (!session || session.expiresAt < new Date()) {
      throw new UnauthorizedException({
        error: 'UNAUTHORIZED',
        message: 'Invalid or expired refresh token',
      });
    }

    if (session.revokedAt && session.revokedReason === 'rotated') {
      await this.revokeFamily(session.familyId, 'reuse_detected');
      throw new UnauthorizedException({
        error: 'REFRESH_REUSE_DETECTED',
        message: 'Refresh token reuse detected — all sessions revoked',
      });
    }
    if (session.revokedAt) {
      throw new UnauthorizedException({
        error: 'UNAUTHORIZED',
        message: 'Invalid or expired refresh token',
      });
    }

    // Claim the token atomically first (guards two parallel refreshes racing
    // on the same token); losing the race is treated as reuse.
    const claim = await this.prisma.refreshSession.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'rotated' },
    });
    if (claim.count === 0) {
      await this.revokeFamily(session.familyId, 'reuse_detected');
      throw new UnauthorizedException({
        error: 'REFRESH_REUSE_DETECTED',
        message: 'Refresh token reuse detected — all sessions revoked',
      });
    }

    let profile: AuthUserProfileDto;
    try {
      profile = await this.loadProfile(session.userId);
    } catch {
      // Deactivated or deleted mid-session: nothing in this family survives.
      await this.revokeFamily(session.familyId, 'inactive');
      throw new UnauthorizedException({
        error: 'UNAUTHORIZED',
        message: 'Invalid or expired refresh token',
      });
    }

    return this.issueTokens(profile, meta, session.familyId);
  }

  /** Review 2026-11-25 (HIGH): revoke one refresh token (logout). */
  async logout(refreshToken?: string): Promise<void> {
    if (!refreshToken) return;
    await this.prisma.refreshSession.updateMany({
      where: {
        tokenHash: this.hashToken(refreshToken),
        revokedAt: null,
      },
      data: { revokedAt: new Date(), revokedReason: 'logout' },
    });
  }

  private async revokeAllForUser(
    userId: string,
    reason: string,
  ): Promise<void> {
    await this.prisma.refreshSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }

  private async revokeFamily(familyId: string, reason: string): Promise<void> {
    await this.prisma.refreshSession.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private refreshTtlMs(configured: string): number {
    const m = /^(\d+)([dhm])$/.exec(configured.trim());
    if (!m) return 7 * 24 * 60 * 60_000;
    const n = Number(m[1]);
    const unitMs =
      m[2] === 'd' ? 86_400_000 : m[2] === 'h' ? 3_600_000 : 60_000;
    return n * unitMs;
  }

  async me(userId: string): Promise<AuthUserProfileDto> {
    return this.loadProfile(userId);
  }

  async loadProfile(userId: string): Promise<AuthUserProfileDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        roles: {
          include: {
            role: {
              include: {
                permissions: { include: { permission: true } },
              },
            },
          },
        },
        branchAccess: true,
        siteAccess: true,
      },
    });
    if (!user || !user.isActive) {
      throw new ForbiddenException('User inactive or not found');
    }
    return this.toProfile(user);
  }

  /**
   * §4 Harden A7 — union direct UserSiteAccess with all sites under
   * UserBranchAccess branches (org-scoped). Default-deny unchanged when both empty.
   */
  private async resolveAllowedSiteIds(user: {
    organizationId: string;
    branchAccess: Array<{ branchId: string }>;
    siteAccess: Array<{ siteId: string }>;
  }): Promise<string[]> {
    const direct = user.siteAccess.map((s) => s.siteId);
    const branchIds = user.branchAccess.map((b) => b.branchId);
    if (branchIds.length === 0) {
      return [...new Set(direct)];
    }
    const branchSites = await this.prisma.site.findMany({
      where: {
        organizationId: user.organizationId,
        branchId: { in: branchIds },
      },
      select: { id: true },
    });
    return [...new Set([...direct, ...branchSites.map((s) => s.id)])];
  }

  private async toProfile(user: {
    id: string;
    email: string;
    fullName: string;
    organizationId: string;
    customerId?: string | null;
    supplierId?: string | null;
    b2bPartnerId?: string | null;
    mustChangePassword?: boolean;
    roles: Array<{
      role: {
        code: string;
        permissions: Array<{ permission: { code: string } }>;
      };
    }>;
    branchAccess: Array<{ branchId: string }>;
    siteAccess: Array<{ siteId: string }>;
  }): Promise<AuthUserProfileDto> {
    const roles = user.roles.map((r) => r.role.code);
    const permissions = [
      ...new Set(
        user.roles.flatMap((r) =>
          r.role.permissions.map((p) => p.permission.code),
        ),
      ),
    ];
    const allowedSiteIds = await this.resolveAllowedSiteIds(user);
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      organizationId: user.organizationId,
      customerId: user.customerId ?? null,
      supplierId: user.supplierId ?? null,
      b2bPartnerId: user.b2bPartnerId ?? null,
      mustChangePassword: user.mustChangePassword === true,
      roles,
      permissions,
      allowedBranchIds: user.branchAccess.map((b) => b.branchId),
      allowedSiteIds,
    };
  }

  private async issueTokens(
    user: AuthUserProfileDto,
    meta?: { ip?: string; userAgent?: string },
    familyId: string = randomUUID(),
  ) {
    const accessPayload: AuthUser & { sub: string } = {
      sub: user.id,
      id: user.id,
      email: user.email,
      organizationId: user.organizationId,
      fullName: user.fullName,
      roles: user.roles,
      permissions: user.permissions,
      allowedBranchIds: user.allowedBranchIds,
      allowedSiteIds: user.allowedSiteIds,
      customerId: user.customerId ?? null,
      supplierId: user.supplierId ?? null,
      b2bPartnerId: user.b2bPartnerId ?? null,
      mustChangePassword: user.mustChangePassword === true,
    };

    const expiresIn = this.config.get('JWT_EXPIRES_IN', '15m') as `${number}m`;
    const refreshExpires = this.config.get(
      'REFRESH_TOKEN_EXPIRES_IN',
      '7d',
    ) as `${number}d`;

    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(accessPayload, { expiresIn }),
      // jti keeps every refresh token distinct: two signs of the same subject
      // within the same second would otherwise produce an identical JWT and
      // collide with the unique tokenHash on rotation.
      this.jwt.signAsync(
        { sub: user.id, typ: 'refresh', jti: randomUUID() },
        { expiresIn: refreshExpires },
      ),
    ]);

    // Review 2026-11-25 (HIGH): persist only the SHA-256 hash so the token is
    // rotatable/revocable; the raw token never touches the database.
    await this.prisma.refreshSession.create({
      data: {
        userId: user.id,
        familyId,
        tokenHash: this.hashToken(refreshToken),
        expiresAt: new Date(Date.now() + this.refreshTtlMs(refreshExpires)),
        ipAddress: meta?.ip,
        userAgent: meta?.userAgent,
      },
    });

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: 900,
    };
  }
}
