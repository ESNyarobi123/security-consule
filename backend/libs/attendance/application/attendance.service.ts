import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { ShiftStatus, AttendanceMethod, GuardStatus, AssignmentStatus, DeploymentStatus } from '@prisma/client';
import {
  PrismaService,
  AuthUser,
  evaluateGeofence,
  type GeofenceEvaluation,
  assertSiteAccess,
  isGuardSelfScoped,
  resolveSiteIdFilter,
  siteScopeWhere,
} from '@pssms/shared';

/** Module 8-G — cannot start a new duty punch / alertness duty window. */
const DUTY_BLOCKED_STATUSES: GuardStatus[] = [
  GuardStatus.TERMINATED,
  GuardStatus.SUSPENDED,
  GuardStatus.ABSENT,
];

function assertGuardCanStartDuty(status: GuardStatus): void {
  if (DUTY_BLOCKED_STATUSES.includes(status)) {
    throw new BadRequestException({
      error: 'GUARD_STATUS_BLOCKS_DUTY',
      message: `Guard status ${status} cannot clock in`,
      status,
    });
  }
}

/** Device-normalized guard punch resolved inside the attendance domain. */
export interface DevicePunchInput {
  employeeNumber?: string;
  siteId?: string;
  direction?: 'IN' | 'OUT';
  eventType?: string;
  capturedAt?: string;
  clientEventId?: string;
}

export interface DevicePunchResult {
  id: string;
  action: 'clock-in' | 'clock-out';
  duplicate?: boolean;
}
import { AuditService } from '@pssms/audit';
import { GuardsService } from '@pssms/workforce';
import { AlertnessService } from './alertness.service';
import {
  AttendanceListItemDto,
  AttendanceResponseDto,
  ClockInDto,
  ClockOutDto,
  LiveLocationItemDto,
  SupervisorAttendanceResponseDto,
  SupervisorBranchScopeDto,
  SupervisorClockInDto,
  SupervisorMySitesResponseDto,
  SupervisorSelfClockInDto,
  SupervisorSelfClockOutDto,
} from '../presentation/dto/attendance.dto';

/** Staff roles that may approve / supervisor-punch despite also holding GUARD. */
const ATTENDANCE_SUPERVISE_ROLES = new Set([
  'SUPER_ADMIN',
  'GENERAL_MANAGER',
  'HR_OFFICER',
  'SUPERVISOR',
  'FIELD_OFFICER',
  'BRANCH_MANAGER',
  'REGIONAL_MANAGER',
  'OPERATIONS_MANAGER',
  'TECHNICAL_MANAGER',
  'BD_MANAGER',
  'CONTROL_ROOM',
  'DEVELOPER',
  'CEO',
  'CMD',
  'LEGAL',
  'MARKETING',
]);

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly guards: GuardsService,
    private readonly alertness: AlertnessService,
  ) {}

  /** Roles that may use supervisor self clock-in/out (supervisor app). */
  private readonly supervisorVisitRoles = new Set([
    'SUPER_ADMIN',
    'GENERAL_MANAGER',
    'OPERATIONS_MANAGER',
    'REGIONAL_MANAGER',
    'BRANCH_MANAGER',
    'SUPERVISOR',
    'FIELD_OFFICER',
    'TECHNICAL_MANAGER',
    'BD_MANAGER',
    'CONTROL_ROOM',
    'DEVELOPER',
  ]);

  private assertSupervisorVisitUser(user: AuthUser): void {
    if (!user.roles.some((r) => this.supervisorVisitRoles.has(r))) {
      throw new ForbiddenException({
        error: 'FORBIDDEN',
        message: 'Role cannot use supervisor site clock-in',
      });
    }
  }

  private toSupervisorDto(
    row: {
      id: string;
      userId: string;
      employeeId: string | null;
      siteId: string;
      clockInAt: Date;
      clockOutAt: Date | null;
      clockInGeofence: string | null;
      clockInDistanceM: number | null;
      clockOutGeofence: string | null;
      clockOutDistanceM: number | null;
      remarks: string | null;
    },
    extras?: {
      fullName?: string | null;
      siteCode?: string | null;
      siteName?: string | null;
      duplicate?: boolean;
    },
  ): SupervisorAttendanceResponseDto {
    return {
      id: row.id,
      userId: row.userId,
      employeeId: row.employeeId,
      fullName: extras?.fullName ?? null,
      siteId: row.siteId,
      siteCode: extras?.siteCode ?? null,
      siteName: extras?.siteName ?? null,
      clockInAt: row.clockInAt,
      clockOutAt: row.clockOutAt,
      clockInGeofence: row.clockInGeofence,
      clockInDistanceM: row.clockInDistanceM,
      clockOutGeofence: row.clockOutGeofence,
      clockOutDistanceM: row.clockOutDistanceM,
      remarks: row.remarks,
      ...(extras?.duplicate ? { duplicate: true } : {}),
    };
  }

  async supervisorSelfClockIn(
    dto: SupervisorSelfClockInDto,
    user: AuthUser,
  ): Promise<SupervisorAttendanceResponseDto> {
    this.assertSupervisorVisitUser(user);

    if (dto.clientEventId) {
      const dup = await this.prisma.supervisorAttendance.findUnique({
        where: { clientEventId: dto.clientEventId },
      });
      if (dup) {
        const site = await this.prisma.site.findFirst({
          where: { id: dup.siteId, organizationId: user.organizationId },
          select: { code: true, name: true },
        });
        return this.toSupervisorDto(dup, {
          fullName: user.fullName,
          siteCode: site?.code ?? null,
          siteName: site?.name ?? null,
          duplicate: true,
        });
      }
    }

    const site = await this.prisma.site.findFirst({
      where: { id: dto.siteId, organizationId: user.organizationId },
    });
    if (!site) throw new NotFoundException('Site not found');
    assertSiteAccess(user, dto.siteId);

    const now = new Date();
    const open = await this.prisma.supervisorAttendance.findFirst({
      where: {
        organizationId: user.organizationId,
        userId: user.id,
        siteId: dto.siteId,
        clockOutAt: null,
        clockInAt: { gte: new Date(now.getTime() - 16 * 60 * 60_000) },
      },
      orderBy: { clockInAt: 'desc' },
    });
    if (open) {
      return this.toSupervisorDto(open, {
        fullName: user.fullName,
        siteCode: site.code,
        siteName: site.name,
        duplicate: true,
      });
    }

    const fence = evaluateGeofence({
      latitude: dto.gps?.latitude ?? null,
      longitude: dto.gps?.longitude ?? null,
      siteLatitude: site.latitude,
      siteLongitude: site.longitude,
      radiusM: site.geofenceRadiusM,
      accuracyM: dto.gps?.accuracyMeters ?? null,
      gpsSource: dto.gps?.source ?? 'live',
    });
    const employee = await this.prisma.employee.findFirst({
      where: { organizationId: user.organizationId, userId: user.id },
      select: { id: true },
    });
    const created = await this.prisma.supervisorAttendance.create({
      data: {
        organizationId: user.organizationId,
        userId: user.id,
        employeeId: employee?.id ?? null,
        siteId: dto.siteId,
        clockInAt: now,
        deviceClockInAt: dto.deviceTime ? new Date(dto.deviceTime) : now,
        serverReceivedAt: now,
        clockInLatitude: dto.gps?.latitude ?? null,
        clockInLongitude: dto.gps?.longitude ?? null,
        clockInDistanceM: fence.distanceM,
        clockInGeofence: fence.status,
        clockInAccuracyM: dto.gps?.accuracyMeters ?? null,
        clockInGpsSource: dto.gps ? dto.gps.source ?? 'live' : 'no_gps',
        clientEventId: dto.clientEventId,
        remarks: dto.remarks?.trim() || null,
      },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'supervisor.visit.clocked-in',
      resourceType: 'SupervisorAttendance',
      resourceId: created.id,
      after: { ...created, geofenceReason: fence.reason },
    });

    return this.toSupervisorDto(created, {
      fullName: user.fullName,
      siteCode: site.code,
      siteName: site.name,
    });
  }

  async supervisorSelfClockOut(
    dto: SupervisorSelfClockOutDto,
    user: AuthUser,
  ): Promise<SupervisorAttendanceResponseDto> {
    this.assertSupervisorVisitUser(user);

    if (dto.clientEventId) {
      const dup = await this.prisma.supervisorAttendance.findUnique({
        where: { clockOutClientEventId: dto.clientEventId },
      });
      if (dup) {
        const site = await this.prisma.site.findFirst({
          where: { id: dup.siteId, organizationId: user.organizationId },
          select: { code: true, name: true },
        });
        return this.toSupervisorDto(dup, {
          fullName: user.fullName,
          siteCode: site?.code ?? null,
          siteName: site?.name ?? null,
          duplicate: true,
        });
      }
    }

    const site = await this.prisma.site.findFirst({
      where: { id: dto.siteId, organizationId: user.organizationId },
    });
    if (!site) throw new NotFoundException('Site not found');
    assertSiteAccess(user, dto.siteId);

    const now = new Date();
    const open = await this.prisma.supervisorAttendance.findFirst({
      where: {
        organizationId: user.organizationId,
        userId: user.id,
        siteId: dto.siteId,
        clockOutAt: null,
        clockInAt: { gte: new Date(now.getTime() - 16 * 60 * 60_000) },
      },
      orderBy: { clockInAt: 'desc' },
    });
    if (!open) {
      throw new BadRequestException({
        error: 'NO_OPEN_VISIT',
        message: 'Clock in at this site first',
      });
    }

    const fence = evaluateGeofence({
      latitude: dto.gps?.latitude ?? null,
      longitude: dto.gps?.longitude ?? null,
      siteLatitude: site.latitude,
      siteLongitude: site.longitude,
      radiusM: site.geofenceRadiusM,
      accuracyM: dto.gps?.accuracyMeters ?? null,
      gpsSource: dto.gps?.source ?? 'live',
    });
    const remarks = dto.remarks?.trim()
      ? open.remarks
        ? `${open.remarks}; ${dto.remarks.trim()}`
        : dto.remarks.trim()
      : open.remarks;
    const updated = await this.prisma.supervisorAttendance.update({
      where: { id: open.id },
      data: {
        clockOutAt: now,
        deviceClockOutAt: dto.deviceTime ? new Date(dto.deviceTime) : now,
        clockOutLatitude: dto.gps?.latitude ?? null,
        clockOutLongitude: dto.gps?.longitude ?? null,
        clockOutDistanceM: fence.distanceM,
        clockOutGeofence: fence.status,
        clockOutAccuracyM: dto.gps?.accuracyMeters ?? null,
        clockOutGpsSource: dto.gps ? dto.gps.source ?? 'live' : 'no_gps',
        clockOutClientEventId: dto.clientEventId,
        remarks,
      },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'supervisor.visit.clocked-out',
      resourceType: 'SupervisorAttendance',
      resourceId: updated.id,
      before: open,
      after: { ...updated, geofenceReason: fence.reason },
    });

    return this.toSupervisorDto(updated, {
      fullName: user.fullName,
      siteCode: site.code,
      siteName: site.name,
    });
  }

  async listMySupervisorSites(
    user: AuthUser,
  ): Promise<SupervisorMySitesResponseDto> {
    this.assertSupervisorVisitUser(user);
    const siteFilter = resolveSiteIdFilter(user);
    const sites = await this.prisma.site.findMany({
      where: {
        organizationId: user.organizationId,
        isActive: true,
        ...(siteFilter !== null ? { id: { in: siteFilter } } : {}),
      },
      orderBy: { code: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        latitude: true,
        longitude: true,
        geofenceRadiusM: true,
      },
    });

    const now = new Date();
    const cutoff = new Date(now.getTime() - 16 * 60 * 60_000);
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    // Supervisor multi-site spec — additive scope shape.
    // directSiteGrants: rows of UserSiteAccess for this user (direct grants only;
    // branch-inherited access does not count). branchGrants: UserBranchAccess rows,
    // expanded below to each branch's ACTIVE sites in the caller organization
    // (mirrors jwt.strategy withBranchSites / auth.service resolveAllowedSiteIds).
    const [openRows, todayRows] = await Promise.all([
      this.prisma.supervisorAttendance.findMany({
        where: {
          organizationId: user.organizationId,
          userId: user.id,
          clockOutAt: null,
          clockInAt: { gte: cutoff },
        },
        orderBy: { clockInAt: 'desc' },
      }),
      this.prisma.supervisorAttendance.findMany({
        where: {
          organizationId: user.organizationId,
          userId: user.id,
          clockInAt: { gte: todayStart },
        },
        select: { siteId: true },
      }),
    ]);
    const openBySite = new Map<string, (typeof openRows)[number]>();
    for (const row of openRows) {
      if (!openBySite.has(row.siteId)) openBySite.set(row.siteId, row);
    }
    const countBySite = new Map<string, number>();
    for (const row of todayRows) {
      countBySite.set(row.siteId, (countBySite.get(row.siteId) ?? 0) + 1);
    }

    const [directSiteGrants, branchGrants] = await Promise.all([
      this.prisma.userSiteAccess.findMany({
        where: {
          userId: user.id,
          siteId: { in: sites.map((s) => s.id) },
        },
        select: { siteId: true },
      }),
      this.prisma.userBranchAccess.findMany({
        where: { userId: user.id },
        select: { branchId: true },
      }),
    ]);

    // branchScope — UserBranchAccess grants expanded to each branch's ACTIVE
    // sites in the caller organization (organizationId + isActive, mirroring
    // jwt.strategy withBranchSites). A grant with no active sites still
    // appears, with an empty siteIds array.
    const branchScope: SupervisorBranchScopeDto[] = [];
    if (branchGrants.length > 0) {
      const branches = await this.prisma.branch.findMany({
        where: {
          organizationId: user.organizationId,
          id: { in: branchGrants.map((b) => b.branchId) },
        },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      });
      const branchSites =
        branches.length > 0
          ? await this.prisma.site.findMany({
              where: {
                organizationId: user.organizationId,
                branchId: { in: branches.map((b) => b.id) },
                isActive: true,
              },
              select: { id: true, branchId: true },
            })
          : [];
      const siteIdsByBranch = new Map<string, string[]>();
      for (const s of branchSites) {
        const list = siteIdsByBranch.get(s.branchId) ?? [];
        list.push(s.id);
        siteIdsByBranch.set(s.branchId, list);
      }
      for (const b of branches) {
        branchScope.push({
          id: b.id,
          name: b.name,
          siteIds: siteIdsByBranch.get(b.id) ?? [],
        });
      }
    }

    const dedicatedSiteIds = new Set(
      directSiteGrants.map((g) => g.siteId),
    );
    return {
      sites: sites.map((s) => {
        const open = openBySite.get(s.id);
        return {
          id: s.id,
          code: s.code,
          name: s.name,
          latitude: s.latitude,
          longitude: s.longitude,
          geofenceRadiusM: s.geofenceRadiusM,
          openAttendanceId: open?.id ?? null,
          clockInAt: open?.clockInAt ?? null,
          todayVisits: countBySite.get(s.id) ?? 0,
          dedicated: dedicatedSiteIds.has(s.id),
        };
      }),
      branchScope,
    };
  }

  async listSupervisorVisits(
    user: AuthUser,
    siteId?: string,
  ): Promise<SupervisorAttendanceResponseDto[]> {
    const rows = await this.prisma.supervisorAttendance.findMany({
      where: {
        organizationId: user.organizationId,
        ...siteScopeWhere(user, siteId),
      },
      orderBy: { clockInAt: 'desc' },
      take: 100,
    });
    if (rows.length === 0) return [];
    const siteIds = [...new Set(rows.map((r) => r.siteId))];
    const userIds = [...new Set(rows.map((r) => r.userId))];
    const [sites, users] = await Promise.all([
      this.prisma.site.findMany({
        where: { organizationId: user.organizationId, id: { in: siteIds } },
        select: { id: true, code: true, name: true },
      }),
      this.prisma.user.findMany({
        where: { organizationId: user.organizationId, id: { in: userIds } },
        select: { id: true, fullName: true },
      }),
    ]);
    const siteMap = new Map(sites.map((s) => [s.id, s]));
    const userMap = new Map(users.map((u) => [u.id, u.fullName]));
    return rows.map((r) => {
      const site = siteMap.get(r.siteId);
      return this.toSupervisorDto(r, {
        fullName: userMap.get(r.userId) ?? null,
        siteCode: site?.code ?? null,
        siteName: site?.name ?? null,
      });
    });
  }

  /**
   * Approve + supervisor punch require a positive supervise role allowlist
   * (not merely operations.manage — CCTV_OPERATOR must not approve punches).
   */
  private assertCanSuperviseAttendance(user: AuthUser): void {
    if (!user.roles.some((r) => ATTENDANCE_SUPERVISE_ROLES.has(r))) {
      throw new ForbiddenException({
        error: 'FORBIDDEN',
        message: 'Role cannot approve or supervisor-punch attendance',
      });
    }
  }

  async clockIn(dto: ClockInDto, user: AuthUser): Promise<AttendanceResponseDto> {
    if (dto.clientEventId) {
      const dup = await this.prisma.guardAttendance.findUnique({
        where: { clientEventId: dto.clientEventId },
      });
      if (dup) return this.toDto(dup, true);
    }

    const guard = await this.guards.getByUserId(user.id, user.organizationId);
    if (!guard) throw new BadRequestException('User is not a registered guard');
    assertGuardCanStartDuty(guard.status);

    const site = await this.prisma.site.findFirst({
      where: { id: dto.siteId, organizationId: user.organizationId },
    });
    if (!site) throw new NotFoundException('Site not found');
    assertSiteAccess(user, dto.siteId);

    if (dto.shiftId) {
      const shift = await this.prisma.shift.findFirst({
        where: {
          id: dto.shiftId,
          organizationId: user.organizationId,
          siteId: dto.siteId,
        },
        select: { id: true },
      });
      if (!shift) throw new NotFoundException('Shift not found');
    }

    // Review 2026-11-25 (HIGH): backstop against duplicate clock-ins. The app
    // mints a new clientEventId per press, so the UNIQUE dedupe above cannot
    // catch a re-press / reinstall while the guard is still on duty. One open
    // attendance per guard+site (within a 16h window) is the invariant.
    const open = await this.prisma.guardAttendance.findFirst({
      where: {
        organizationId: user.organizationId,
        guardId: guard.id,
        siteId: dto.siteId,
        clockOutAt: null,
        clockInAt: { gte: new Date(Date.now() - 16 * 60 * 60_000) },
      },
      orderBy: { clockInAt: 'desc' },
    });
    if (open) return this.toDto(open, true);

    // LINDO — evaluate against this site's own radius. Old app builds do not
    // send `source`; treat that as a live fix (they are upgraded in Awamu 2).
    const fence = evaluateGeofence({
      latitude: dto.gps.latitude,
      longitude: dto.gps.longitude,
      siteLatitude: site.latitude,
      siteLongitude: site.longitude,
      radiusM: site.geofenceRadiusM,
      accuracyM: dto.gps.accuracyMeters ?? null,
      gpsSource: dto.gps.source ?? 'live',
    });
    const geofenceOk = fence.status === 'INSIDE' || fence.reason === 'NO_SITE_COORDS';

    const serverNow = new Date();
    const deviceTime = dto.deviceTime ? new Date(dto.deviceTime) : serverNow;

    const attendance = await this.prisma.guardAttendance.create({
      data: {
        organizationId: user.organizationId,
        guardId: guard.id,
        siteId: dto.siteId,
        shiftId: dto.shiftId,
        clockInAt: serverNow,
        clockInMethod: dto.method,
        clockInLatitude: dto.gps.latitude,
        clockInLongitude: dto.gps.longitude,
        clockInDistanceM: fence.distanceM,
        clockInGeofence: fence.status,
        clockInAccuracyM: dto.gps.accuracyMeters ?? null,
        clockInGpsSource: dto.gps.source ?? null,
        alertnessFrequencyMinutes: dto.frequencyMinutes ?? null,
        deviceClockInAt: deviceTime,
        serverReceivedAt: serverNow,
        clientEventId: dto.clientEventId,
        remarks: geofenceOk ? undefined : 'GEOFENCE_WARNING',
      },
    });

    if (dto.shiftId) {
      await this.prisma.shift.updateMany({
        where: { id: dto.shiftId, status: ShiftStatus.SCHEDULED },
        data: { status: ShiftStatus.ACTIVE },
      });
    }

    const auto = await this.alertness.scheduleForDuty({
      organizationId: user.organizationId,
      actorId: user.id,
      guardId: guard.id,
      siteId: dto.siteId,
      shiftId: dto.shiftId,
      clockInAt: serverNow,
      frequencyMinutes: dto.frequencyMinutes ?? null,
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'guard.clocked-in',
      resourceType: 'GuardAttendance',
      resourceId: attendance.id,
      after: {
        ...attendance,
        geofenceVerified: geofenceOk,
        geofenceReason: fence.reason,
        alertnessChecksScheduled: auto.scheduled,
      },
    });

    return this.toDto(attendance, geofenceOk, auto.scheduled, fence);
  }

  /** Supervisor manual clock-in when guard mobile punch fails (method SUPERVISOR). */
  async supervisorClockIn(
    dto: SupervisorClockInDto,
    user: AuthUser,
  ): Promise<AttendanceResponseDto> {
    this.assertCanSuperviseAttendance(user);

    const guard = await this.prisma.guardProfile.findFirst({
      where: { id: dto.guardId, organizationId: user.organizationId },
    });
    if (!guard) throw new NotFoundException('Guard not found');
    assertGuardCanStartDuty(guard.status);

    const site = await this.prisma.site.findFirst({
      where: { id: dto.siteId, organizationId: user.organizationId },
    });
    if (!site) throw new NotFoundException('Site not found');
    assertSiteAccess(user, dto.siteId);

    if (dto.shiftId) {
      const shift = await this.prisma.shift.findFirst({
        where: {
          id: dto.shiftId,
          organizationId: user.organizationId,
          siteId: dto.siteId,
        },
        select: { id: true },
      });
      if (!shift) throw new NotFoundException('Shift not found');
    }

    const open = await this.prisma.guardAttendance.findFirst({
      where: {
        organizationId: user.organizationId,
        guardId: guard.id,
        clockOutAt: null,
      },
    });
    if (open) {
      throw new ConflictException({
        error: 'OPEN_ATTENDANCE_EXISTS',
        message: 'Guard already has an open attendance record',
        attendanceId: open.id,
      });
    }

    const noGps = !dto.gps;
    const latitude = dto.gps?.latitude ?? site.latitude ?? 0;
    const longitude = dto.gps?.longitude ?? site.longitude ?? 0;

    // LINDO — a supervisor punch is evaluated the same way; without a fix we
    // fall back to the site point, which is recorded as NO_GPS.
    const fence = dto.gps
      ? evaluateGeofence({
          latitude,
          longitude,
          siteLatitude: site.latitude,
          siteLongitude: site.longitude,
          radiusM: site.geofenceRadiusM,
          accuracyM: dto.gps.accuracyMeters ?? null,
          gpsSource: dto.gps.source ?? 'live',
        })
      : evaluateGeofence({
          latitude: null,
          longitude: null,
          siteLatitude: site.latitude,
          siteLongitude: site.longitude,
          radiusM: site.geofenceRadiusM,
        });
    const geofenceOk =
      fence.status === 'INSIDE' || fence.reason === 'NO_SITE_COORDS';

    const remarkParts: string[] = [];
    if (dto.remarks?.trim()) remarkParts.push(dto.remarks.trim());
    if (noGps) remarkParts.push('NO_GPS');
    else if (!geofenceOk) remarkParts.push('GEOFENCE_WARNING');

    const serverNow = new Date();
    const attendance = await this.prisma.guardAttendance.create({
      data: {
        organizationId: user.organizationId,
        guardId: guard.id,
        siteId: dto.siteId,
        shiftId: dto.shiftId,
        clockInAt: serverNow,
        clockInMethod: AttendanceMethod.SUPERVISOR,
        clockInLatitude: latitude,
        clockInLongitude: longitude,
        clockInDistanceM: fence.distanceM,
        clockInGeofence: fence.status,
        clockInAccuracyM: dto.gps?.accuracyMeters ?? null,
        clockInGpsSource: dto.gps?.source ?? (noGps ? 'supervisor_no_gps' : null),
        alertnessFrequencyMinutes: dto.frequencyMinutes ?? null,
        deviceClockInAt: serverNow,
        serverReceivedAt: serverNow,
        remarks: remarkParts.length ? remarkParts.join('; ') : undefined,
      },
    });

    if (dto.shiftId) {
      await this.prisma.shift.updateMany({
        where: {
          id: dto.shiftId,
          organizationId: user.organizationId,
          status: ShiftStatus.SCHEDULED,
        },
        data: { status: ShiftStatus.ACTIVE },
      });
    }

    const auto = await this.alertness.scheduleForDuty({
      organizationId: user.organizationId,
      actorId: user.id,
      guardId: guard.id,
      siteId: dto.siteId,
      shiftId: dto.shiftId,
      clockInAt: serverNow,
      frequencyMinutes: dto.frequencyMinutes ?? null,
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'attendance.supervisor-clock-in',
      resourceType: 'GuardAttendance',
      resourceId: attendance.id,
      after: {
        ...attendance,
        geofenceVerified: geofenceOk,
        alertnessChecksScheduled: auto.scheduled,
        supervisorActorId: user.id,
      },
    });

    return this.toDto(attendance, geofenceOk, auto.scheduled, fence);
  }

  async clockOut(dto: ClockOutDto, user: AuthUser): Promise<AttendanceResponseDto> {
    if (dto.clientEventId) {
      const dup = await this.prisma.guardAttendance.findUnique({
        where: { clockOutClientEventId: dto.clientEventId },
      });
      if (dup) return this.toDto(dup, true);
    }

    const guard = await this.guards.getByUserId(user.id, user.organizationId);
    if (!guard) throw new BadRequestException('User is not a registered guard');

    const attendance = await this.prisma.guardAttendance.findFirst({
      where: {
        id: dto.attendanceId,
        organizationId: user.organizationId,
        guardId: guard.id,
      },
    });
    if (!attendance) throw new NotFoundException('Attendance not found');
    if (attendance.clockOutAt) throw new BadRequestException('Already clocked out');

    // LINDO — clock-out was never geofence-checked before; the guard could end
    // the shift from anywhere and nothing recorded it.
    const site = await this.prisma.site.findFirst({
      where: { id: attendance.siteId, organizationId: user.organizationId },
      select: {
        latitude: true,
        longitude: true,
        geofenceRadiusM: true,
      },
    });
    const fence = evaluateGeofence({
      latitude: dto.gps.latitude,
      longitude: dto.gps.longitude,
      siteLatitude: site?.latitude ?? null,
      siteLongitude: site?.longitude ?? null,
      radiusM: site?.geofenceRadiusM ?? null,
      accuracyM: dto.gps.accuracyMeters ?? null,
      gpsSource: dto.gps.source ?? 'live',
    });
    const geofenceOk =
      fence.status === 'INSIDE' || fence.reason === 'NO_SITE_COORDS';

    const serverNow = new Date();
    const updated = await this.prisma.guardAttendance.update({
      where: { id: attendance.id },
      data: {
        clockOutAt: serverNow,
        clockOutMethod: dto.method,
        clockOutLatitude: dto.gps.latitude,
        clockOutLongitude: dto.gps.longitude,
        clockOutDistanceM: fence.distanceM,
        clockOutGeofence: fence.status,
        clockOutAccuracyM: dto.gps.accuracyMeters ?? null,
        clockOutGpsSource: dto.gps.source ?? null,
        deviceClockOutAt: dto.deviceTime ? new Date(dto.deviceTime) : serverNow,
        clockOutClientEventId: dto.clientEventId,
        ...(geofenceOk || (attendance.remarks ?? '').includes('GEOFENCE_WARNING')
          ? {}
          : { remarks: [attendance.remarks, 'GEOFENCE_WARNING'].filter(Boolean).join('; ') }),
      },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'guard.clocked-out',
      resourceType: 'GuardAttendance',
      resourceId: updated.id,
      after: {
        ...updated,
        geofenceVerified: geofenceOk,
        geofenceReason: fence.reason,
      },
    });

    // Event stub: attendance.period-closed → payroll snapshot (Phase 4)

    return this.toDto(updated, geofenceOk, 0, fence);
  }

  /**
   * Module 8-E — when ops marks a guard ABSENT, close any open punch so the
   * roster is not left "on duty". Uses SUPERVISOR clock-out + STATUS_ABSENT remark.
   */
  async closeOpenForGuardAbsent(
    guardId: string,
    user: AuthUser,
    meta?: { reason?: string },
  ): Promise<{ closedIds: string[] }> {
    const open = await this.prisma.guardAttendance.findMany({
      where: {
        organizationId: user.organizationId,
        guardId,
        clockOutAt: null,
      },
    });
    if (open.length === 0) return { closedIds: [] };

    const serverNow = new Date();
    const reason = meta?.reason?.trim();
    const closedIds: string[] = [];

    for (const row of open) {
      const remarkParts = [row.remarks, 'STATUS_ABSENT'];
      if (reason) remarkParts.push(reason);
      const updated = await this.prisma.guardAttendance.update({
        where: { id: row.id },
        data: {
          clockOutAt: serverNow,
          clockOutMethod: AttendanceMethod.SUPERVISOR,
          clockOutLatitude: row.clockInLatitude,
          clockOutLongitude: row.clockInLongitude,
          deviceClockOutAt: serverNow,
          remarks: remarkParts.filter(Boolean).join('; '),
        },
      });
      closedIds.push(updated.id);
      await this.audit.record({
        organizationId: user.organizationId,
        actorId: user.id,
        action: 'attendance.closed_for_absent',
        resourceType: 'GuardAttendance',
        resourceId: updated.id,
        before: row,
        after: {
          ...updated,
          guardId,
          trigger: 'guard.status.ABSENT',
        },
      });
    }

    return { closedIds };
  }

  /**
   * Ingest a guard attendance punch from a biometric/card terminal. The device
   * identifies the guard by employee number (not a logged-in user) and has no
   * GPS, so this bypasses the geofence path. It toggles clock-in ↔ clock-out
   * based on the guard's open attendance (explicit `direction` overrides).
   *
   * Returns null when the guard cannot be resolved (event kept store-only) so a
   * misconfigured device never rejects the whole ingest batch.
   */
  async ingestDevicePunch(
    dto: DevicePunchInput,
    user: AuthUser,
  ): Promise<DevicePunchResult | null> {
    if (!dto.employeeNumber || !dto.siteId) return null;

    const guard = await this.prisma.guardProfile.findFirst({
      where: {
        organizationId: user.organizationId,
        employeeNumber: dto.employeeNumber,
      },
    });
    if (!guard) return null;

    if (dto.clientEventId) {
      const dupIn = await this.prisma.guardAttendance.findUnique({
        where: { clientEventId: dto.clientEventId },
      });
      if (dupIn) return { id: dupIn.id, action: 'clock-in', duplicate: true };
      const dupOut = await this.prisma.guardAttendance.findUnique({
        where: { clockOutClientEventId: dto.clientEventId },
      });
      if (dupOut) return { id: dupOut.id, action: 'clock-out', duplicate: true };
    }

    const method = this.mapPunchMethod(dto.eventType);
    const capturedAt = dto.capturedAt ? new Date(dto.capturedAt) : new Date();
    const serverNow = new Date();

    const open = await this.prisma.guardAttendance.findFirst({
      where: {
        organizationId: user.organizationId,
        guardId: guard.id,
        clockOutAt: null,
      },
      orderBy: { clockInAt: 'desc' },
    });

    if (open && dto.direction !== 'IN') {
      const updated = await this.prisma.guardAttendance.update({
        where: { id: open.id },
        data: {
          clockOutAt: serverNow,
          clockOutMethod: method,
          deviceClockOutAt: capturedAt,
          clockOutClientEventId: dto.clientEventId,
        },
      });
      await this.audit.record({
        organizationId: user.organizationId,
        actorId: user.id,
        action: 'guard.clocked-out',
        resourceType: 'GuardAttendance',
        resourceId: updated.id,
        after: { ...updated, via: 'device' },
      });
      return { id: updated.id, action: 'clock-out' };
    }

    // Module 8-G — allow clock-out while ABSENT; block new clock-in (store-only).
    if (DUTY_BLOCKED_STATUSES.includes(guard.status)) {
      return null;
    }

    const created = await this.prisma.guardAttendance.create({
      data: {
        organizationId: user.organizationId,
        guardId: guard.id,
        siteId: dto.siteId,
        clockInAt: serverNow,
        clockInMethod: method,
        deviceClockInAt: capturedAt,
        serverReceivedAt: serverNow,
        clientEventId: dto.clientEventId,
      },
    });
    const auto = await this.alertness.scheduleForDuty({
      organizationId: user.organizationId,
      actorId: user.id,
      guardId: guard.id,
      siteId: dto.siteId,
      clockInAt: serverNow,
    });
    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'guard.clocked-in',
      resourceType: 'GuardAttendance',
      resourceId: created.id,
      after: {
        ...created,
        via: 'device',
        alertnessChecksScheduled: auto.scheduled,
      },
    });
    return { id: created.id, action: 'clock-in' };
  }

  private mapPunchMethod(eventType?: string): AttendanceMethod {
    switch (eventType) {
      case 'FACE_RECOGNITION':
        return AttendanceMethod.FACE;
      case 'CARD_TAP':
        return AttendanceMethod.NFC;
      case 'QR_SCAN':
        return AttendanceMethod.QR;
      case 'FINGERPRINT_SCAN':
      case 'ATTENDANCE_PUNCH':
      default:
        return AttendanceMethod.FINGERPRINT;
    }
  }

  async list(
    organizationId: string,
    user: AuthUser,
    siteId?: string,
    supervisorApproved?: boolean,
    from?: Date,
    to?: Date,
  ): Promise<AttendanceListItemDto[]> {
    const fromOk = from && !Number.isNaN(from.getTime()) ? from : undefined;
    const toOk = to && !Number.isNaN(to.getTime()) ? to : undefined;

    let selfGuardId: string | undefined;
    if (isGuardSelfScoped(user)) {
      const self = await this.guards.getByUserId(user.id, organizationId);
      if (!self) {
        throw new ForbiddenException({
          error: 'GUARD_SCOPE_DENIED',
          message: 'No guard profile linked to this user',
        });
      }
      selfGuardId = self.id;
    }

    const rows = await this.prisma.guardAttendance.findMany({
      where: {
        organizationId,
        ...(selfGuardId
          ? { guardId: selfGuardId }
          : siteScopeWhere(user, siteId)),
        ...(typeof supervisorApproved === 'boolean'
          ? { supervisorApproved }
          : {}),
        ...(fromOk || toOk
          ? {
              clockInAt: {
                ...(fromOk ? { gte: fromOk } : {}),
                ...(toOk ? { lt: toOk } : {}),
              },
            }
          : {}),
      },
      orderBy: { clockInAt: 'desc' },
      take: 100,
    });
    const shiftIds = [
      ...new Set(
        rows.map((r) => r.shiftId).filter((id): id is string => id != null),
      ),
    ];
    const shifts =
      shiftIds.length > 0
        ? await this.prisma.shift.findMany({
            where: { organizationId, id: { in: shiftIds } },
            select: { id: true, startAt: true, endAt: true },
          })
        : [];
    const shiftById = new Map(shifts.map((s) => [s.id, s]));

    return rows.map((a) =>
      this.enrichListItem(
        a,
        a.shiftId ? shiftById.get(a.shiftId) : undefined,
      ),
    );
  }

  async approve(id: string, user: AuthUser): Promise<AttendanceListItemDto> {
    this.assertCanSuperviseAttendance(user);

    const attendance = await this.prisma.guardAttendance.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    if (!attendance) throw new NotFoundException('Attendance not found');
    assertSiteAccess(user, attendance.siteId);

    if (attendance.supervisorApproved) {
      const shift = await this.loadShiftTiming(
        user.organizationId,
        attendance.shiftId,
      );
      return this.enrichListItem(attendance, shift);
    }

    const guard = await this.prisma.guardProfile.findFirst({
      where: {
        id: attendance.guardId,
        organizationId: user.organizationId,
      },
    });
    if (!guard) throw new NotFoundException('Guard profile not found');
    if (guard.userId === user.id) {
      throw new ForbiddenException({
        error: 'CREATOR_CANNOT_APPROVE',
        message: 'Supervisor cannot approve their own guard attendance',
      });
    }

    const updated = await this.prisma.guardAttendance.update({
      where: { id: attendance.id },
      data: { supervisorApproved: true },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'attendance.supervisor-approved',
      resourceType: 'GuardAttendance',
      resourceId: updated.id,
      after: updated,
    });

    const shift = await this.loadShiftTiming(
      user.organizationId,
      updated.shiftId,
    );
    return this.enrichListItem(updated, shift);
  }

  private async loadShiftTiming(
    organizationId: string,
    shiftId: string | null | undefined,
  ): Promise<{ id: string; startAt: Date; endAt: Date } | undefined> {
    if (!shiftId) return undefined;
    return (
      (await this.prisma.shift.findFirst({
        where: { id: shiftId, organizationId },
        select: { id: true, startAt: true, endAt: true },
      })) ?? undefined
    );
  }

  async getMyDuty(user: AuthUser): Promise<{
    guardId: string;
    employeeNumber: string;
    fullName: string | null;
    site: {
      id: string;
      code: string;
      name: string;
      latitude: number | null;
      longitude: number | null;
      geofenceRadiusM: number;
    } | null;
    post: {
      id: string;
      code: string;
      name: string;
    } | null;
    shift: {
      id: string;
      name: string;
      startAt: Date;
      endAt: Date;
      status: string;
      supervisorId: string | null;
      supervisorName: string | null;
    } | null;
    deploymentId: string | null;
    note: string;
  }> {
    const guard = await this.guards.getByUserId(user.id, user.organizationId);
    if (!guard) {
      throw new BadRequestException({
        error: 'NOT_A_GUARD',
        message: 'No guard profile is linked to this login',
      });
    }

    const deployment = await this.prisma.guardDeployment.findFirst({
      where: {
        organizationId: user.organizationId,
        guardId: guard.id,
        status: DeploymentStatus.ACTIVE,
      },
      orderBy: { startDate: 'desc' },
    });

    const siteSelect = {
      id: true,
      code: true,
      name: true,
      latitude: true,
      longitude: true,
      geofenceRadiusM: true,
    } as const;
    let site: {
      id: string;
      code: string;
      name: string;
      latitude: number | null;
      longitude: number | null;
      geofenceRadiusM: number;
    } | null = null;
    if (deployment) {
      site = await this.prisma.site.findFirst({
        where: {
          id: deployment.siteId,
          organizationId: user.organizationId,
          isActive: true,
        },
        select: siteSelect,
      });
    }
    if (!site) {
      const allowed = user.allowedSiteIds.filter(Boolean);
      if (allowed.length > 0) {
        site = await this.prisma.site.findFirst({
          where: {
            organizationId: user.organizationId,
            id: { in: allowed },
            isActive: true,
          },
          select: siteSelect,
          orderBy: { code: 'asc' },
        });
      }
    }

    const post = deployment?.postId
      ? await this.prisma.sitePost.findFirst({
          where: {
            id: deployment.postId,
            organizationId: user.organizationId,
            siteId: deployment.siteId,
          },
          select: { id: true, code: true, name: true },
        })
      : null;

    const now = new Date();
    const assignments = await this.prisma.shiftAssignment.findMany({
      where: {
        guardId: guard.id,
        status: { in: [AssignmentStatus.ASSIGNED, AssignmentStatus.CONFIRMED] },
        shift: {
          organizationId: user.organizationId,
          ...(site ? { siteId: site.id } : {}),
          status: { not: ShiftStatus.CANCELLED },
        },
      },
      include: { shift: true },
      orderBy: { shift: { startAt: 'asc' } },
    });

    const current =
      assignments.find(
        (a) => a.shift.startAt <= now && a.shift.endAt >= now,
      ) ??
      assignments.find((a) => a.shift.startAt > now) ??
      assignments[assignments.length - 1] ??
      null;

    let supervisorName: string | null = null;
    if (current?.supervisorId) {
      const supervisor = await this.prisma.user.findFirst({
        where: {
          id: current.supervisorId,
          organizationId: user.organizationId,
        },
        select: { fullName: true },
      });
      supervisorName = supervisor?.fullName ?? null;
    }

    const note = site
      ? current
        ? 'Assigned site and shift for this duty.'
        : 'Assigned site found. No shift assignment yet — clock-in still records GPS.'
      : 'No ACTIVE deployment or allowed site. Ask Branch Ops to deploy you.';

    return {
      guardId: guard.id,
      employeeNumber: guard.employeeNumber,
      fullName: user.fullName ?? null,
      site,
      post,
      shift: current
        ? {
            id: current.shift.id,
            name: current.shift.name,
            startAt: current.shift.startAt,
            endAt: current.shift.endAt,
            status: current.shift.status,
            supervisorId: current.supervisorId,
            supervisorName,
          }
        : null,
      deploymentId: deployment?.id ?? null,
      note,
    };
  }

  /**
   * LINDO — one periodic on-duty ping, pushed by the guard app through
   * /field/sync (offline-safe). Attaches to the guard's OPEN attendance.
   */
  async recordLocationPing(
    input: {
      siteId: string;
      attendanceId?: string;
      gps: {
        latitude: number;
        longitude: number;
        accuracyMeters?: number;
        source?: string;
      };
    },
    deviceTime: Date,
    clientEventId: string,
    user: AuthUser,
  ): Promise<{ id: string; duplicate: boolean }> {
    const existing = await this.prisma.guardLocationPing.findUnique({
      where: { clientEventId },
    });
    if (existing) return { id: existing.id, duplicate: true };

    const guard = await this.guards.getByUserId(user.id, user.organizationId);
    if (!guard) throw new BadRequestException('User is not a registered guard');

    const attendance = await this.prisma.guardAttendance.findFirst({
      where: {
        organizationId: user.organizationId,
        guardId: guard.id,
        clockOutAt: null,
        ...(input.attendanceId
          ? { id: input.attendanceId }
          : { siteId: input.siteId }),
      },
      orderBy: { clockInAt: 'desc' },
    });
    if (!attendance) {
      throw new BadRequestException({
        error: 'NO_OPEN_ATTENDANCE',
        message: 'No open attendance record for this location ping',
      });
    }

    // One ping per attendance per 5 minutes — a backlog of stale pings must
    // not flood the table or the alert path.
    const recent = await this.prisma.guardLocationPing.findFirst({
      where: {
        attendanceId: attendance.id,
        serverReceivedAt: { gte: new Date(Date.now() - 5 * 60_000) },
      },
      orderBy: { serverReceivedAt: 'desc' },
    });
    if (recent) return { id: recent.id, duplicate: true };

    const site = await this.prisma.site.findFirst({
      where: { id: attendance.siteId, organizationId: user.organizationId },
      select: {
        id: true,
        code: true,
        latitude: true,
        longitude: true,
        geofenceRadiusM: true,
      },
    });

    const fence = evaluateGeofence({
      latitude: input.gps.latitude,
      longitude: input.gps.longitude,
      siteLatitude: site?.latitude ?? null,
      siteLongitude: site?.longitude ?? null,
      radiusM: site?.geofenceRadiusM ?? null,
      accuracyM: input.gps.accuracyMeters ?? null,
      gpsSource: input.gps.source ?? 'live',
    });

    const ping = await this.prisma.guardLocationPing.create({
      data: {
        organizationId: user.organizationId,
        guardId: guard.id,
        attendanceId: attendance.id,
        siteId: attendance.siteId,
        latitude: input.gps.latitude,
        longitude: input.gps.longitude,
        accuracyM: input.gps.accuracyMeters ?? null,
        distanceM: fence.distanceM,
        geofence: fence.status,
        gpsSource: input.gps.source ?? 'live',
        deviceTime,
        clientEventId,
      },
    });

    if (fence.status === 'OUTSIDE' && site) {
      await this.raiseGeofenceExitAlert(
        user,
        guard.id,
        attendance.id,
        site,
        fence.distanceM,
      );
    }

    return { id: ping.id, duplicate: false };
  }

  /**
   * LINDO — a guard left the protected area while on duty. One unacknowledged
   * GEOFENCE_EXIT alert per guard per 30 minutes (a wanderer must not create
   * an alert every ping).
   */
  private async raiseGeofenceExitAlert(
    user: AuthUser,
    guardId: string,
    attendanceId: string,
    site: { id: string; code: string },
    distanceM: number | null,
  ): Promise<void> {
    const since = new Date(Date.now() - 30 * 60_000);
    const recent = await this.prisma.fieldAlert.findFirst({
      where: {
        organizationId: user.organizationId,
        guardId,
        alertType: 'GEOFENCE_EXIT',
        acknowledged: false,
        createdAt: { gte: since },
      },
      select: { id: true },
    });
    if (recent) return;

    const alert = await this.prisma.fieldAlert.create({
      data: {
        organizationId: user.organizationId,
        siteId: site.id,
        guardId,
        alertType: 'GEOFENCE_EXIT',
        severity: 'MEDIUM',
        message:
          `Guard is OUTSIDE the ${site.code} LINDO` +
          (distanceM != null ? ` — about ${Math.round(distanceM)} m from the site centre` : '') +
          '. Confirm with the supervisor.',
        escalationStage: 'SUPERVISOR',
      },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'guard.geofence-exit',
      resourceType: 'FieldAlert',
      resourceId: alert.id,
      after: {
        attendanceId,
        siteId: site.id,
        distanceM,
      },
    });
  }

  /**
   * LINDO — guards on duty and where they were last seen, for supervisors and
   * branch/ops. Falls back to the clock-in fix when no ping has arrived yet.
   */
  async liveLocations(
    user: AuthUser,
    siteId?: string,
  ): Promise<LiveLocationItemDto[]> {
    if (isGuardSelfScoped(user)) {
      throw new ForbiddenException({
        error: 'FORBIDDEN',
        message: 'Guard accounts cannot read other guards locations',
      });
    }

    const open = await this.prisma.guardAttendance.findMany({
      where: {
        organizationId: user.organizationId,
        clockOutAt: null,
        ...siteScopeWhere(user, siteId),
      },
      orderBy: { clockInAt: 'desc' },
      take: 200,
    });
    if (open.length === 0) return [];

    const guardIds = [...new Set(open.map((a) => a.guardId))];
    const siteIds = [...new Set(open.map((a) => a.siteId))];
    const attendanceIds = open.map((a) => a.id);

    const [guards, sites, pings] = await Promise.all([
      this.prisma.guardProfile.findMany({
        where: { organizationId: user.organizationId, id: { in: guardIds } },
        select: { id: true, employeeNumber: true, userId: true },
      }),
      this.prisma.site.findMany({
        where: { organizationId: user.organizationId, id: { in: siteIds } },
        select: { id: true, code: true, name: true },
      }),
      this.prisma.guardLocationPing.findMany({
        where: { attendanceId: { in: attendanceIds } },
        orderBy: { serverReceivedAt: 'desc' },
        take: 1000,
      }),
    ]);

    const users = await this.prisma.user.findMany({
      where: { id: { in: guards.map((g) => g.userId) } },
      select: { id: true, fullName: true },
    });

    const guardById = new Map(guards.map((g) => [g.id, g]));
    const siteById = new Map(sites.map((s) => [s.id, s]));
    const userById = new Map(users.map((u) => [u.id, u]));
    const lastPing = new Map<string, (typeof pings)[number]>();
    for (const ping of pings) {
      if (ping.attendanceId && !lastPing.has(ping.attendanceId)) {
        lastPing.set(ping.attendanceId, ping);
      }
    }

    const staleMs = 30 * 60_000;
    const now = Date.now();

    return open.map((a) => {
      const ping = lastPing.get(a.id);
      const guard = guardById.get(a.guardId);
      const site = siteById.get(a.siteId);
      const lastSeenAt = ping?.serverReceivedAt ?? a.clockInAt;
      return {
        attendanceId: a.id,
        guardId: a.guardId,
        employeeNumber: guard?.employeeNumber ?? null,
        guardName: guard ? (userById.get(guard.userId)?.fullName ?? null) : null,
        siteId: a.siteId,
        siteCode: site?.code ?? null,
        siteName: site?.name ?? null,
        clockInAt: a.clockInAt,
        lastSeenAt,
        latitude: ping?.latitude ?? a.clockInLatitude ?? null,
        longitude: ping?.longitude ?? a.clockInLongitude ?? null,
        distanceM: ping?.distanceM ?? a.clockInDistanceM ?? null,
        geofence: ping?.geofence ?? a.clockInGeofence ?? null,
        gpsSource: ping?.gpsSource ?? a.clockInGpsSource ?? null,
        stale: now - lastSeenAt.getTime() > staleMs,
      };
    });
  }

  private toDto(
    a: {
      id: string;
      guardId: string;
      siteId: string;
      clockInAt: Date;
      clockOutAt: Date | null;
      syncStatus: string;
      remarks?: string | null;
      clockInGeofence?: string | null;
      clockInDistanceM?: number | null;
    },
    geofenceVerified: boolean,
    alertnessChecksScheduled = 0,
    fence?: GeofenceEvaluation,
  ): AttendanceResponseDto {
    return {
      id: a.id,
      guardId: a.guardId,
      siteId: a.siteId,
      clockInAt: a.clockInAt,
      clockOutAt: a.clockOutAt,
      syncStatus: a.syncStatus,
      geofenceVerified,
      geofence: fence?.status ?? a.clockInGeofence ?? null,
      distanceM: fence?.distanceM ?? a.clockInDistanceM ?? null,
      alertnessChecksScheduled,
    };
  }

  private enrichListItem(
    a: {
      id: string;
      guardId: string;
      siteId: string;
      shiftId: string | null;
      clockInAt: Date;
      clockOutAt: Date | null;
      clockInMethod: AttendanceMethod;
      clockOutMethod: AttendanceMethod | null;
      supervisorApproved: boolean;
      remarks: string | null;
      syncStatus: string;
      clockInGeofence?: string | null;
      clockInDistanceM?: number | null;
      clockInGpsSource?: string | null;
    },
    shift?: { startAt: Date; endAt: Date },
  ): AttendanceListItemDto {
    const remarks = a.remarks ?? '';
    const geofenceWarning = remarks.includes('GEOFENCE_WARNING');

    let isLate = false;
    let lateMinutes = 0;
    let isOvertime = false;
    let overtimeMinutes = 0;

    if (shift) {
      if (a.clockInAt > shift.startAt) {
        lateMinutes = Math.ceil(
          (a.clockInAt.getTime() - shift.startAt.getTime()) / 60000,
        );
        isLate = lateMinutes > 0;
      }
      if (a.clockOutAt && a.clockOutAt > shift.endAt) {
        overtimeMinutes = Math.ceil(
          (a.clockOutAt.getTime() - shift.endAt.getTime()) / 60000,
        );
        isOvertime = overtimeMinutes > 0;
      }
    }

    return {
      id: a.id,
      guardId: a.guardId,
      siteId: a.siteId,
      shiftId: a.shiftId,
      clockInAt: a.clockInAt,
      clockOutAt: a.clockOutAt,
      clockInMethod: a.clockInMethod,
      clockOutMethod: a.clockOutMethod,
      geofenceWarning,
      geofence: a.clockInGeofence ?? null,
      distanceM: a.clockInDistanceM ?? null,
      gpsSource: a.clockInGpsSource ?? null,
      isLate,
      lateMinutes,
      isOvertime,
      overtimeMinutes,
      supervisorApproved: a.supervisorApproved,
      remarks: a.remarks,
      syncStatus: a.syncStatus,
    };
  }
}
