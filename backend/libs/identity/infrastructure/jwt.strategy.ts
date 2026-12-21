import { AuthService } from "../application/auth.service";
import { ForbiddenException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { AuthUser, PrismaService } from '@pssms/shared';
import * as jwt from 'jsonwebtoken';
import { passportJwtSecret } from 'jwks-rsa';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { KeycloakUserMapperService } from '../application/keycloak-user-mapper.service';
import { OidcConfigService } from '../application/oidc-config.service';

type LocalJwtPayload = AuthUser & { sub: string; typ?: string; iss?: string };

/**
 * Dual JWT (AUTH_MODE=dual|local|keycloak).
 * Routes by `iss` then enforces alg per path (Keycloak → RS256 only, local → HS256 only)
 * to prevent HS/RS algorithm-confusion attacks (WorkOS / Auth0 guidance).
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  private readonly logger = new Logger(JwtStrategy.name);
  private readonly keycloakIssuer: string | null;

  constructor(
    config: ConfigService,
    private readonly oidc: OidcConfigService,
    private readonly keycloakMapper: KeycloakUserMapperService,
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
  ) {
    const issuer = oidc.getIssuer();
    const jwksUri = oidc.getJwksUri(issuer);
    // No fallback: a default secret makes tokens forgeable. Presence and
    // strength are enforced at boot by assertStrongJwtSecret() in main.ts.
    const jwtSecret = config.get<string>('JWT_SECRET')!;
    const allowsKeycloak = oidc.allowsKeycloakTokens();
    const allowsLocal = oidc.allowsLocalTokens();

    const jwksSecret =
      jwksUri != null
        ? passportJwtSecret({
            cache: true,
            rateLimit: true,
            jwksRequestsPerMinute: 10,
            jwksUri,
          })
        : null;

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      // Both allowed at strategy level so dual mode works; secretOrKeyProvider
      // rejects mismatched `alg` before the wrong key type is used.
      algorithms: ['HS256', 'RS256'],
      secretOrKeyProvider: (
        _request: unknown,
        rawJwtToken: string,
        done: (err: Error | null, secretOrKey?: string | Buffer) => void,
      ) => {
        try {
          const decoded = jwt.decode(rawJwtToken, { complete: true }) as {
            header?: { alg?: string };
            payload?: { iss?: string };
          } | null;
          const alg = decoded?.header?.alg;
          const iss = decoded?.payload?.iss;
          const isKeycloak = !!iss && !!issuer && iss === issuer;

          if (isKeycloak) {
            if (!allowsKeycloak || !jwksSecret) {
              return done(
                new UnauthorizedException(
                  'Keycloak tokens are not accepted in the current AUTH_MODE',
                ),
              );
            }
            if (alg !== 'RS256') {
              return done(
                new UnauthorizedException(
                  'Keycloak tokens must use RS256',
                ),
              );
            }
            return jwksSecret(_request, rawJwtToken, done);
          }

          if (!allowsLocal) {
            return done(
              new UnauthorizedException(
                'Local tokens are not accepted in the current AUTH_MODE',
              ),
            );
          }
          if (alg !== 'HS256') {
            return done(
              new UnauthorizedException('Local tokens must use HS256'),
            );
          }
          return done(null, jwtSecret);
        } catch (err) {
          return done(err as Error);
        }
      },
    });

    this.keycloakIssuer = issuer;
  }

  async validate(
    payload: LocalJwtPayload & {
      preferred_username?: string;
      email?: string;
      email_verified?: boolean;
      azp?: string;
      aud?: string | string[];
    },
  ): Promise<AuthUser> {
    // Review 2026-11-25 (HIGH): a refresh token signed with the same secret
    // must never authenticate an API request — it would strip organizationId
    // and silently skip the RLS transaction in OrgContextInterceptor.
    // Case-insensitive: local tokens use `typ: 'refresh'`; Keycloak refresh
    // tokens carry `typ: 'Refresh'` and must be rejected the same way.
    if (
      typeof payload.typ === 'string' &&
      payload.typ.toLowerCase() === 'refresh'
    ) {
      throw new UnauthorizedException({
        error: 'UNAUTHORIZED',
        message: 'Refresh tokens cannot authenticate API requests',
      });
    }

    const isKeycloak =
      !!payload.iss &&
      !!this.keycloakIssuer &&
      payload.iss === this.keycloakIssuer;

    if (isKeycloak) {
      const allowed = this.oidc.getAllowedAzp();
      if (allowed.length > 0) {
        const azp = payload.azp;
        if (!azp || !allowed.includes(azp)) {
          throw new UnauthorizedException({
            error: 'UNAUTHORIZED',
            message: 'Keycloak token client (azp) is not allowed',
          });
        }
      }
      return this.withBranchSites(
        await this.keycloakMapper.mapToAuthUser({
          sub: payload.sub,
          iss: payload.iss,
          email: payload.email,
          preferred_username: payload.preferred_username,
          email_verified: payload.email_verified,
        }),
      );
    }

    // Local access tokens identify the account. Resolve mutable grants on every request.
    const id = payload.sub ?? payload.id;
    if (!id) throw new UnauthorizedException();
    try {
      const profile = await this.auth.loadProfile(id);
      if (profile.organizationId !== payload.organizationId) throw new UnauthorizedException();
      return profile;
    } catch (err) {
      if (err instanceof ForbiddenException) throw new UnauthorizedException('Account inactive');
      throw err;
    }
  }

  /**
   * A7 — expand branch ACLs to live site ids on every request.
   *
   * The token is minted at login, so a brand-new site created by a branch
   * manager was invisible (and unusable: gates, checkpoints, deployments,
   * attendance) until the access token expired. Branch→site is a cheap,
   * indexed lookup, so we resolve it per request and union it with the
   * explicit site grants. Failure to resolve fails closed (branch-only users
   * keep no site access rather than every site).
   */
  private async withBranchSites(user: AuthUser): Promise<AuthUser> {
    const branchIds = user.allowedBranchIds ?? [];
    if (branchIds.length === 0 || !user.organizationId) {
      return user;
    }

    try {
      const sites = await this.prisma.site.findMany({
        where: {
          organizationId: user.organizationId,
          branchId: { in: branchIds },
          isActive: true,
        },
        select: { id: true },
      });
      const merged = new Set<string>(user.allowedSiteIds ?? []);
      for (const site of sites) merged.add(site.id);
      return { ...user, allowedSiteIds: [...merged] };
    } catch (err) {
      this.logger.warn(
        `Branch→site expansion failed for user ${user.id}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return user;
    }
  }
}
