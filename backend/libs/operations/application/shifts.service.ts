import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssignmentStatus,
  DeploymentStatus,
  EmployeeStatus,
  GuardStatus,
} from '@prisma/client';
import {
  PrismaService,
  AuthUser,
  assertSiteAccess,
  siteScopeWhere,
} from '@pssms/shared';
import { AuditService } from '@pssms/audit';
import {
  CreateShiftDto,
  GenerateMonthRosterDto,
  MonthRosterDayDto,
  MonthRosterResultDto,
  ReplaceShiftAssignmentDto,
  ShiftResponseDto,
  UpdateShiftDto,
} from '../presentation/dto/operations.dto';
import {
  MAX_SHIFT_HOURS,
  MIN_SHIFT_HOURS,
  isRoleExcludedFromShifts,
  shiftDurationHours,
} from './shift-policy';

const DUTY_BLOCKING_GUARD_STATUSES: GuardStatus[] = [
  GuardStatus.ABSENT,
  GuardStatus.SUSPENDED,
  GuardStatus.TERMINATED,
];

const DUTY_BLOCKING_EMPLOYEE_STATUSES: EmployeeStatus[] = [
  EmployeeStatus.SUSPENDED,
  EmployeeStatus.TERMINATED,
];

/** Off days are stored at midnight UTC; compare them as local calendar days. */
function localDateKeys(
  startMs: number,
  endMs: number,
  utcOffsetMinutes: number,
): string[] {
  const toKey = (ms: number) =>
    new Date(ms - utcOffsetMinutes * 60_000).toISOString().slice(0, 10);
  const first = toKey(startMs);
  const last = toKey(Math.max(startMs, endMs - 1));
  const keys: string[] = [];
  const cursor = new Date(`${first}T00:00:00.000Z`);
  const end = new Date(`${last}T00:00:00.000Z`);
  while (cursor.getTime() <= end.getTime()) {
    keys.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return keys;
}

type Interval = { start: number; end: number };

function overlapsAny(
  intervals: Interval[] | undefined,
  start: number,
  end: number,
): boolean {
  return (intervals ?? []).some((i) => i.start < end && i.end > start);
}

function addInterval(
  map: Map<string, Interval[]>,
  id: string,
  start: number,
  end: number,
): void {
  const list = map.get(id) ?? [];
  list.push({ start, end });
  map.set(id, list);
}

function httpErrorMessage(err: HttpException): string {
  const response = err.getResponse();
  if (typeof response === 'string') return response;
  if (response && typeof response === 'object') {
    const message = (response as { message?: unknown }).message;
    if (Array.isArray(message)) return message.join('; ');
    if (typeof message === 'string') return message;
  }
  return err.message;
}

@Injectable()
export class ShiftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(dto: CreateShiftDto, user: AuthUser): Promise<ShiftResponseDto> {
    const site = await this.prisma.site.findFirst({
      where: { id: dto.siteId, organizationId: user.organizationId },
    });
    if (!site) throw new NotFoundException('Site not found');
    assertSiteAccess(user, dto.siteId);

    // Marekebisho 2026-11-29 — one continuous window, 1h..48h, end after start.
    const startAt = new Date(dto.startAt);
    const endAt = new Date(dto.endAt);
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
      throw new BadRequestException({
        error: 'INVALID_SHIFT_WINDOW',
        message: 'Shift start and end must be valid dates',
      });
    }
    if (endAt.getTime() <= startAt.getTime()) {
      throw new BadRequestException({
        error: 'INVALID_SHIFT_WINDOW',
        message: 'Shift end must be after its start',
      });
    }
    const hours = (endAt.getTime() - startAt.getTime()) / 3_600_000;
    if (hours < MIN_SHIFT_HOURS) {
      throw new BadRequestException({
        error: 'SHIFT_TOO_SHORT',
        message: `A shift must be at least ${MIN_SHIFT_HOURS} hour long`,
      });
    }
    if (hours > MAX_SHIFT_HOURS) {
      throw new BadRequestException({
        error: 'SHIFT_TOO_LONG',
        message: `A shift cannot exceed ${MAX_SHIFT_HOURS} hours`,
      });
    }

    const uniqueGuardIds = [...new Set(dto.guardIds ?? [])];
    const uniqueEmployeeIds = [...new Set(dto.employeeIds ?? [])];
    if (uniqueGuardIds.length === 0 && uniqueEmployeeIds.length === 0) {
      throw new BadRequestException({
        error: 'SHIFT_NEEDS_ASSIGNEES',
        message: 'Assign at least one guard or staff member',
      });
    }

    if (uniqueGuardIds.length > 0) {
      const orgGuards = await this.prisma.guardProfile.findMany({
        where: {
          id: { in: uniqueGuardIds },
          organizationId: user.organizationId,
        },
        select: { id: true, status: true, employeeNumber: true },
      });
      if (orgGuards.length !== uniqueGuardIds.length) {
        throw new BadRequestException(
          'One or more guards are not in your organization',
        );
      }
      const blocked = orgGuards.filter((g) =>
        DUTY_BLOCKING_GUARD_STATUSES.includes(g.status),
      );
      if (blocked.length > 0) {
        throw new BadRequestException({
          error: 'GUARD_STATUS_BLOCKS_DUTY',
          message: `Cannot roster: ${blocked
            .map((g) => `${g.employeeNumber} (${g.status})`)
            .join(', ')}`,
        });
      }

      // Marekebisho #5 — a guard is never rostered on their own off day.
      // Compare calendar days: an off day is stored at 00:00 UTC, which is
      // before a daytime shift in UTC+ zones, so a UTC window check misses it.
      const offDayKeys = localDateKeys(
        startAt.getTime(),
        endAt.getTime(),
        dto.utcOffsetMinutes ?? 0,
      );
      const offDays = await this.prisma.guardOffDay.findMany({
        where: {
          guardId: { in: uniqueGuardIds },
          date: {
            gte: new Date(`${offDayKeys[0]}T00:00:00.000Z`),
            lte: new Date(
              `${offDayKeys[offDayKeys.length - 1]}T00:00:00.000Z`,
            ),
          },
        },
        select: { guardId: true, date: true },
      });
      const offKeysByGuard = new Map<string, Set<string>>();
      for (const row of offDays) {
        const key = row.date.toISOString().slice(0, 10);
        if (!offDayKeys.includes(key)) continue;
        const keys = offKeysByGuard.get(row.guardId) ?? new Set<string>();
        keys.add(key);
        offKeysByGuard.set(row.guardId, keys);
      }
      if (offKeysByGuard.size > 0) {
        const who = orgGuards
          .filter((g) => offKeysByGuard.has(g.id))
          .map((g) => g.employeeNumber)
          .join(', ');
        throw new BadRequestException({
          error: 'GUARD_OFF_DAY',
          message: `Off day falls inside this shift for: ${who}`,
        });
      }

      const overlapping = await this.prisma.shiftAssignment.findFirst({
        where: {
          guardId: { in: uniqueGuardIds },
          status: { not: AssignmentStatus.REPLACED },
          shift: {
            organizationId: user.organizationId,
            status: { not: 'CANCELLED' },
            startAt: { lt: endAt },
            endAt: { gt: startAt },
          },
        },
        select: { shift: { select: { name: true, startAt: true } } },
      });
      if (overlapping) {
        throw new BadRequestException({
          error: 'SHIFT_OVERLAP',
          message: `A rostered guard already has a shift in this window (${overlapping.shift.name})`,
        });
      }
    }

    if (uniqueEmployeeIds.length > 0) {
      const employees = await this.prisma.employee.findMany({
        where: {
          id: { in: uniqueEmployeeIds },
          organizationId: user.organizationId,
        },
        select: {
          id: true,
          fullName: true,
          status: true,
          userId: true,
        },
      });
      if (employees.length !== uniqueEmployeeIds.length) {
        throw new BadRequestException(
          'One or more staff members are not in your organization',
        );
      }
      const blocked = employees.filter((e) =>
        DUTY_BLOCKING_EMPLOYEE_STATUSES.includes(e.status),
      );
      if (blocked.length > 0) {
        throw new BadRequestException({
          error: 'EMPLOYEE_STATUS_BLOCKS_SHIFT',
          message: `Cannot roster: ${blocked
            .map((e) => `${e.fullName} (${e.status})`)
            .join(', ')}`,
        });
      }

      // Marekebisho #6 — CMD, CEO, GM, BM, HoD, HR, Procurement, Legal, DPO
      // and SUPER_ADMIN are never rostered.
      const userIds = employees
        .map((e) => e.userId)
        .filter((id): id is string => !!id);
      if (userIds.length > 0) {
        const roleRows = await this.prisma.userRole.findMany({
          where: { userId: { in: userIds } },
          select: { userId: true, role: { select: { code: true } } },
        });
        const excluded = employees.filter((e) =>
          e.userId
            ? roleRows.some(
                (r) =>
                  r.userId === e.userId && isRoleExcludedFromShifts(r.role.code),
              )
            : false,
        );
        if (excluded.length > 0) {
          throw new BadRequestException({
            error: 'ROLE_NOT_SHIFTABLE',
            message: `These roles are not rostered onto shifts: ${excluded
              .map((e) => e.fullName)
              .join(', ')}`,
          });
        }
      }

      const overlapping = await this.prisma.shiftAssignment.findFirst({
        where: {
          employeeId: { in: uniqueEmployeeIds },
          status: { not: AssignmentStatus.REPLACED },
          shift: {
            organizationId: user.organizationId,
            status: { not: 'CANCELLED' },
            startAt: { lt: endAt },
            endAt: { gt: startAt },
          },
        },
        select: { shift: { select: { name: true } } },
      });
      if (overlapping) {
        throw new BadRequestException({
          error: 'SHIFT_OVERLAP',
          message: `A rostered staff member already has a shift in this window (${overlapping.shift.name})`,
        });
      }
    }

    if (dto.supervisorId) {
      const supervisor = await this.prisma.guardProfile.findFirst({
        where: {
          id: dto.supervisorId,
          organizationId: user.organizationId,
        },
        select: { id: true },
      });
      if (!supervisor) {
        throw new BadRequestException(
          'Supervisor is not in your organization',
        );
      }
    }

    const shift = await this.prisma.shift.create({
      data: {
        organizationId: user.organizationId,
        siteId: dto.siteId,
        name: dto.name,
        startAt,
        endAt,
        durationHours: Math.round(hours),
        ...(dto.alertnessFrequencyMinutes !== undefined
          ? { alertnessFrequencyMinutes: dto.alertnessFrequencyMinutes }
          : {}),
        instructions: dto.instructions,
        createdBy: user.id,
        assignments: {
          create: [
            ...uniqueGuardIds.map((guardId) => ({
              guardId,
              supervisorId: dto.supervisorId,
            })),
            ...uniqueEmployeeIds.map((employeeId) => ({
              employeeId,
              supervisorId: dto.supervisorId,
            })),
          ],
        },
      },
      include: {
        assignments: {
          include: {
            guard: { select: { id: true, employeeNumber: true } },
            employee: {
              select: { id: true, fullName: true, employeeNumber: true },
            },
          },
        },
      },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'shift.created',
      resourceType: 'Shift',
      resourceId: shift.id,
      after: shift,
    });

    return this.toDto(shift);
  }

  async update(
    id: string,
    dto: UpdateShiftDto,
    user: AuthUser,
  ): Promise<ShiftResponseDto> {
    const existing = await this.prisma.shift.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    if (!existing) throw new NotFoundException('Shift not found');
    assertSiteAccess(user, existing.siteId);

    const startAt = dto.startAt ? new Date(dto.startAt) : existing.startAt;
    const endAt = dto.endAt ? new Date(dto.endAt) : existing.endAt;
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
      throw new BadRequestException({
        error: 'INVALID_SHIFT_WINDOW',
        message: 'Shift start and end must be valid dates',
      });
    }
    if (endAt.getTime() <= startAt.getTime()) {
      throw new BadRequestException({
        error: 'INVALID_SHIFT_WINDOW',
        message: 'Shift end must be after its start',
      });
    }
    const hours = (endAt.getTime() - startAt.getTime()) / 3_600_000;
    if (hours < MIN_SHIFT_HOURS) {
      throw new BadRequestException({
        error: 'SHIFT_TOO_SHORT',
        message: `A shift must be at least ${MIN_SHIFT_HOURS} hour long`,
      });
    }
    if (hours > MAX_SHIFT_HOURS) {
      throw new BadRequestException({
        error: 'SHIFT_TOO_LONG',
        message: `A shift cannot exceed ${MAX_SHIFT_HOURS} hours`,
      });
    }

    if (dto.name !== undefined && dto.name.trim().length < 2) {
      throw new BadRequestException('Shift name is required');
    }

    if (dto.supervisorId) {
      const supervisor = await this.prisma.guardProfile.findFirst({
        where: { id: dto.supervisorId, organizationId: user.organizationId },
        select: { id: true },
      });
      if (!supervisor) {
        throw new BadRequestException('Supervisor is not in your organization');
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.supervisorId !== undefined) {
        await tx.shiftAssignment.updateMany({
          where: { shiftId: id },
          data: { supervisorId: dto.supervisorId || null },
        });
      }
      return tx.shift.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.startAt !== undefined ? { startAt } : {}),
          ...(dto.endAt !== undefined ? { endAt } : {}),
          ...(dto.startAt !== undefined || dto.endAt !== undefined
            ? { durationHours: Math.round(hours) }
            : {}),
          ...(dto.instructions !== undefined
            ? { instructions: dto.instructions }
            : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.alertnessFrequencyMinutes !== undefined
            ? { alertnessFrequencyMinutes: dto.alertnessFrequencyMinutes }
            : {}),
        },
        include: {
          assignments: {
            include: {
              guard: { select: { id: true, employeeNumber: true, userId: true } },
              employee: {
                select: { id: true, fullName: true, employeeNumber: true },
              },
            },
          },
        },
      });
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'shift.updated',
      resourceType: 'Shift',
      resourceId: id,
      before: existing,
      after: updated,
    });

    return this.toDto(updated);
  }

  async remove(
    id: string,
    user: AuthUser,
  ): Promise<{ deleted: true; id: string }> {
    const existing = await this.prisma.shift.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    if (!existing) throw new NotFoundException('Shift not found');
    assertSiteAccess(user, existing.siteId);
    await this.prisma.$transaction(async (tx) => {
      await tx.guardAttendance.updateMany({
        where: { shiftId: id },
        data: { shiftId: null },
      });
      await tx.shift.delete({ where: { id } });
    });
    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'shift.deleted',
      resourceType: 'Shift',
      resourceId: id,
      before: existing,
    });
    return { deleted: true, id };
  }

  async relief(siteId: string, user: AuthUser, ids?: string[]) {
    assertSiteAccess(user, siteId);
    const scope = { siteId, organizationId: user.organizationId };
    const site = await this.prisma.site.findFirst({
      where: { id: siteId, organizationId: user.organizationId }, select: { id: true },
    });
    if (!site) throw new NotFoundException('Site not found');
    if (ids !== undefined) {
      const guardIds = [...new Set(ids)];
      await this.assertMonthAssignees(guardIds, [], undefined, user);
      await this.prisma.$transaction(async tx => {
        await tx.siteReliefGuard.deleteMany({ where: scope });
        if (guardIds.length) await tx.siteReliefGuard.createMany({
          data: guardIds.map(guardId => ({ ...scope, guardId })),
        });
      }, { isolationLevel: 'Serializable' });
      await this.audit.record({
        organizationId: user.organizationId, actorId: user.id, action: 'site.relief.updated',
        resourceType: 'Site', resourceId: siteId, after: { guardIds },
      });
      return guardIds;
    }
    const rows = await this.prisma.siteReliefGuard.findMany({ where: scope, orderBy: { guardId: 'asc' } });
    return rows.map(row => row.guardId);
  }

  /**
   * Month roster — one shift per supplied window. Guards on an off day (or
   * already rostered in that window) are left out of that day; a day with no
   * eligible assignee is reported as SKIPPED instead of failing the request.
   */
  async generateMonth(
    dto: GenerateMonthRosterDto,
    user: AuthUser,
  ): Promise<MonthRosterResultDto> {
    const monthMatch = /^(\d{4})-(\d{2})$/.exec(dto.month ?? '');
    if (!monthMatch) {
      throw new BadRequestException({
        error: 'INVALID_MONTH',
        message: 'month must be YYYY-MM',
      });
    }
    const monthNo = Number(monthMatch[2]);
    if (monthNo < 1 || monthNo > 12) {
      throw new BadRequestException({
        error: 'INVALID_MONTH',
        message: 'month must be YYYY-MM',
      });
    }

    const windows = (dto.windows ?? []).map((w) => {
      if (!w.date.startsWith(`${dto.month}-`)) {
        throw new BadRequestException({
          error: 'WINDOW_OUTSIDE_MONTH',
          message: `${w.date} is not in ${dto.month}`,
        });
      }
      const startAt = new Date(w.startAt);
      const endAt = new Date(w.endAt);
      if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
        throw new BadRequestException({
          error: 'INVALID_SHIFT_WINDOW',
          message: `${w.date}: shift start and end must be valid dates`,
        });
      }
      const hours = (endAt.getTime() - startAt.getTime()) / 3_600_000;
      if (hours < MIN_SHIFT_HOURS || hours > 24) {
        throw new BadRequestException({
          error: 'MONTH_SHIFT_LENGTH',
          message: `${w.date}: month roster shifts must be ${MIN_SHIFT_HOURS}–24 hours`,
        });
      }
      return { ...w, startAt, endAt };
    });
    if (windows.length === 0) {
      throw new BadRequestException({
        error: 'NO_WINDOWS',
        message: 'Select at least one day to generate',
      });
    }
    windows.sort((a, b) => a.startAt.getTime() - b.startAt.getTime());

    const site = await this.prisma.site.findFirst({
      where: { id: dto.siteId, organizationId: user.organizationId },
      select: { id: true },
    });
    if (!site) throw new NotFoundException('Site not found');
    assertSiteAccess(user, dto.siteId);

    const uniqueGuardIds = [...new Set(dto.guardIds ?? [])];
    const uniqueEmployeeIds = [...new Set(dto.employeeIds ?? [])];
    if (uniqueGuardIds.length === 0 && uniqueEmployeeIds.length === 0) {
      throw new BadRequestException({
        error: 'SHIFT_NEEDS_ASSIGNEES',
        message: 'Assign at least one guard or staff member',
      });
    }
    await this.assertMonthAssignees(
      uniqueGuardIds,
      uniqueEmployeeIds,
      dto.supervisorId,
      user,
    );

    if (windows.some(w => w.primaryGuardId && !uniqueGuardIds.includes(w.primaryGuardId))) {
      throw new BadRequestException('Date assignments must use the selected roster guards');
    }
    const registered = await this.relief(dto.siteId, user);
    const relief = await this.prisma.guardProfile.findMany({
      where: { organizationId: user.organizationId, id: { in: registered, notIn: uniqueGuardIds },
        status: { notIn: [...DUTY_BLOCKING_GUARD_STATUSES] } },
      select: { id: true }, orderBy: { employeeNumber: 'asc' },
    });
    const candidates = [...uniqueGuardIds, ...relief.map(g => g.id)];
    const minStart = Math.min(...windows.map((w) => w.startAt.getTime()));
    const maxEnd = Math.max(...windows.map((w) => w.endAt.getTime()));

    const offRows = await this.prisma.guardOffDay.findMany({
      where: {
        guardId: { in: candidates },
        date: {
          gte: new Date(minStart - 48 * 3_600_000),
          lte: new Date(maxEnd + 48 * 3_600_000),
        },
      },
      select: { guardId: true, date: true },
    });
    const offByGuard = new Map<string, Set<string>>();
    for (const row of offRows) {
      const key = row.date.toISOString().slice(0, 10);
      const keys = offByGuard.get(row.guardId) ?? new Set<string>();
      keys.add(key);
      offByGuard.set(row.guardId, keys);
    }

    const guardIntervals = new Map<string, Interval[]>();
    const employeeIntervals = new Map<string, Interval[]>();
    if (candidates.length > 0) {
      const rows = await this.prisma.shiftAssignment.findMany({
        where: {
          guardId: { in: candidates },
          status: { not: AssignmentStatus.REPLACED },
          shift: {
            organizationId: user.organizationId,
            status: { not: 'CANCELLED' },
            startAt: { lt: new Date(maxEnd) },
            endAt: { gt: new Date(minStart) },
          },
        },
        select: {
          guardId: true,
          shift: { select: { startAt: true, endAt: true } },
        },
      });
      for (const row of rows) {
        if (!row.guardId) continue;
        addInterval(
          guardIntervals,
          row.guardId,
          row.shift.startAt.getTime(),
          row.shift.endAt.getTime(),
        );
      }
    }
    if (uniqueEmployeeIds.length > 0) {
      const rows = await this.prisma.shiftAssignment.findMany({
        where: {
          employeeId: { in: uniqueEmployeeIds },
          status: { not: AssignmentStatus.REPLACED },
          shift: {
            organizationId: user.organizationId,
            status: { not: 'CANCELLED' },
            startAt: { lt: new Date(maxEnd) },
            endAt: { gt: new Date(minStart) },
          },
        },
        select: {
          employeeId: true,
          shift: { select: { startAt: true, endAt: true } },
        },
      });
      for (const row of rows) {
        if (!row.employeeId) continue;
        addInterval(
          employeeIntervals,
          row.employeeId,
          row.shift.startAt.getTime(),
          row.shift.endAt.getTime(),
        );
      }
    }

    const days: MonthRosterDayDto[] = [];
    for (const window of windows) {
      const startMs = window.startAt.getTime();
      const endMs = window.endAt.getTime();
      const shiftName = `${dto.name} — ${window.date}`;

      const already = await this.prisma.shift.findFirst({
        where: {
          organizationId: user.organizationId,
          siteId: dto.siteId,
          name: shiftName,
          startAt: window.startAt,
        },
        select: { id: true },
      });
      if (already) {
        days.push({
          date: window.date,
          status: 'SKIPPED',
          reason: 'Shift already exists for this day',
        });
        continue;
      }

      const keys = localDateKeys(
        startMs,
        endMs,
        window.utcOffsetMinutes,
      );
      const scheduled = window.primaryGuardId ? [window.primaryGuardId] : uniqueGuardIds;
      const eligibleGuards = scheduled.filter((id) => {
        const off = offByGuard.get(id);
        if (off && keys.some((k) => off.has(k))) return false;
        return !overlapsAny(guardIntervals.get(id), startMs, endMs);
      });
      let missing = scheduled.filter(id => keys.some(k => offByGuard.get(id)?.has(k))).length;
      for (const { id } of relief) {
        if (!missing) break;
        if (keys.some(k => offByGuard.get(id)?.has(k)) ||
            overlapsAny(guardIntervals.get(id), startMs, endMs)) continue;
        eligibleGuards.push(id);
        missing--;
      }
      const eligibleEmployees = uniqueEmployeeIds.filter(
        (id) => !overlapsAny(employeeIntervals.get(id), startMs, endMs),
      );

      if (eligibleGuards.length === 0 && eligibleEmployees.length === 0) {
        days.push({
          date: window.date,
          status: 'SKIPPED',
          reason:
            'No eligible guard or staff for this day (off day or existing shift)',
        });
        continue;
      }

      try {
        const shift = await this.create(
          {
            siteId: dto.siteId,
            name: shiftName,
            startAt: window.startAt.toISOString(),
            endAt: window.endAt.toISOString(),
            guardIds: eligibleGuards,
            ...(eligibleEmployees.length > 0
              ? { employeeIds: eligibleEmployees }
              : {}),
            ...(dto.supervisorId ? { supervisorId: dto.supervisorId } : {}),
            ...(dto.alertnessFrequencyMinutes !== undefined
              ? { alertnessFrequencyMinutes: dto.alertnessFrequencyMinutes }
              : {}),
            ...(dto.instructions ? { instructions: dto.instructions } : {}),
            utcOffsetMinutes: window.utcOffsetMinutes,
          },
          user,
        );
        for (const id of eligibleGuards) {
          addInterval(guardIntervals, id, startMs, endMs);
        }
        for (const id of eligibleEmployees) {
          addInterval(employeeIntervals, id, startMs, endMs);
        }
        days.push({
          date: window.date,
          status: 'CREATED',
          shiftId: shift.id,
          guardIds: eligibleGuards,
          ...(eligibleEmployees.length > 0
            ? { employeeIds: eligibleEmployees }
            : {}),
        });
      } catch (err) {
        if (!(err instanceof HttpException)) throw err;
        days.push({
          date: window.date,
          status: 'SKIPPED',
          reason: httpErrorMessage(err),
        });
      }
    }

    days.sort((a, b) => a.date.localeCompare(b.date));
    return {
      month: dto.month,
      created: days.filter((d) => d.status === 'CREATED').length,
      skipped: days.filter((d) => d.status === 'SKIPPED').length,
      days,
    };
  }

  /** Read-only pre-pass so a bad selection fails once, not once per day. */
  private async assertMonthAssignees(
    guardIds: string[],
    employeeIds: string[],
    supervisorId: string | undefined,
    user: AuthUser,
  ): Promise<void> {
    if (guardIds.length > 0) {
      const guards = await this.prisma.guardProfile.findMany({
        where: { id: { in: guardIds }, organizationId: user.organizationId },
        select: { id: true, status: true, employeeNumber: true },
      });
      if (guards.length !== guardIds.length) {
        throw new BadRequestException(
          'One or more guards are not in your organization',
        );
      }
      const blocked = guards.filter((g) =>
        DUTY_BLOCKING_GUARD_STATUSES.includes(g.status),
      );
      if (blocked.length > 0) {
        throw new BadRequestException({
          error: 'GUARD_STATUS_BLOCKS_DUTY',
          message: `Cannot roster: ${blocked
            .map((g) => `${g.employeeNumber} (${g.status})`)
            .join(', ')}`,
        });
      }
    }

    if (employeeIds.length > 0) {
      const employees = await this.prisma.employee.findMany({
        where: { id: { in: employeeIds }, organizationId: user.organizationId },
        select: {
          id: true,
          fullName: true,
          status: true,
          userId: true,
        },
      });
      if (employees.length !== employeeIds.length) {
        throw new BadRequestException(
          'One or more staff members are not in your organization',
        );
      }
      const blocked = employees.filter((e) =>
        DUTY_BLOCKING_EMPLOYEE_STATUSES.includes(e.status),
      );
      if (blocked.length > 0) {
        throw new BadRequestException({
          error: 'EMPLOYEE_STATUS_BLOCKS_SHIFT',
          message: `Cannot roster: ${blocked
            .map((e) => `${e.fullName} (${e.status})`)
            .join(', ')}`,
        });
      }
      const userIds = employees
        .map((e) => e.userId)
        .filter((id): id is string => !!id);
      if (userIds.length > 0) {
        const roleRows = await this.prisma.userRole.findMany({
          where: { userId: { in: userIds } },
          select: { userId: true, role: { select: { code: true } } },
        });
        const excluded = employees.filter((e) =>
          e.userId
            ? roleRows.some(
                (r) =>
                  r.userId === e.userId && isRoleExcludedFromShifts(r.role.code),
              )
            : false,
        );
        if (excluded.length > 0) {
          throw new BadRequestException({
            error: 'ROLE_NOT_SHIFTABLE',
            message: `These roles are not rostered onto shifts: ${excluded
              .map((e) => e.fullName)
              .join(', ')}`,
          });
        }
      }
    }

    if (supervisorId) {
      const supervisor = await this.prisma.guardProfile.findFirst({
        where: { id: supervisorId, organizationId: user.organizationId },
        select: { id: true },
      });
      if (!supervisor) {
        throw new BadRequestException(
          'Supervisor is not in your organization',
        );
      }
    }
  }

  /**
   * Marekebisho #6 — staff who may be rostered: employees without a guard
   * profile, not suspended/terminated, and not holding an excluded role.
   */
  async listShiftableStaff(user: AuthUser): Promise<
    Array<{
      id: string;
      fullName: string;
      employeeNumber: string;
      employmentType: string;
    }>
  > {
    const employees = await this.prisma.employee.findMany({
      where: {
        organizationId: user.organizationId,
        guardProfileId: null,
        status: {
          notIn: [EmployeeStatus.TERMINATED, EmployeeStatus.SUSPENDED],
        },
      },
      select: {
        id: true,
        fullName: true,
        employeeNumber: true,
        employmentType: true,
        userId: true,
      },
      orderBy: { fullName: 'asc' },
      take: 500,
    });

    const userIds = employees
      .map((e) => e.userId)
      .filter((id): id is string => !!id);
    const roleRows =
      userIds.length > 0
        ? await this.prisma.userRole.findMany({
            where: { userId: { in: userIds } },
            select: { userId: true, role: { select: { code: true } } },
          })
        : [];

    return employees
      .filter(
        (e) =>
          !e.userId ||
          !roleRows.some(
            (r) => r.userId === e.userId && isRoleExcludedFromShifts(r.role.code),
          ),
      )
      .map((e) => ({
        id: e.id,
        fullName: e.fullName,
        employeeNumber: e.employeeNumber,
        employmentType: e.employmentType,
      }));
  }

  async list(
    organizationId: string,
    user: AuthUser,
    siteId?: string,
  ): Promise<ShiftResponseDto[]> {
    const rows = await this.prisma.shift.findMany({
      where: {
        organizationId,
        ...siteScopeWhere(user, siteId),
      },
      include: {
        assignments: {
          include: {
            guard: { select: { id: true, employeeNumber: true, userId: true } },
            employee: {
              select: { id: true, fullName: true, employeeNumber: true },
            },
          },
        },
      },
      orderBy: { startAt: 'desc' },
      take: 100,
    });
    return rows.map((s) => this.toDto(s));
  }

  async confirmAssignment(
    shiftId: string,
    assignmentId: string,
    user: AuthUser,
  ): Promise<ShiftResponseDto> {
    const { shift, assignment } = await this.loadAssignment(
      shiftId,
      assignmentId,
      user,
    );
    if (assignment.guard?.userId === user.id) {
      throw new ForbiddenException({
        error: 'CREATOR_CANNOT_CONFIRM',
        message: 'You cannot confirm your own shift assignment',
      });
    }
    if (assignment.status === AssignmentStatus.REPLACED) {
      throw new BadRequestException('Replaced assignment cannot be confirmed');
    }
    if (assignment.status === AssignmentStatus.CONFIRMED) {
      return this.toDto(shift);
    }
    if (assignment.status !== AssignmentStatus.ASSIGNED) {
      throw new BadRequestException(
        `Cannot confirm assignment in status ${assignment.status}`,
      );
    }

    await this.prisma.shiftAssignment.update({
      where: { id: assignment.id },
      data: { status: AssignmentStatus.CONFIRMED },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'shift.assignment.confirmed',
      resourceType: 'ShiftAssignment',
      resourceId: assignment.id,
      after: { shiftId: shift.id, guardId: assignment.guardId },
    });

    return this.reload(shift.id, user);
  }

  async replaceAssignment(
    shiftId: string,
    assignmentId: string,
    dto: ReplaceShiftAssignmentDto,
    user: AuthUser,
  ): Promise<ShiftResponseDto> {
    const { shift, assignment } = await this.loadAssignment(
      shiftId,
      assignmentId,
      user,
    );
    if (assignment.guard?.userId === user.id) {
      throw new ForbiddenException({
        error: 'CREATOR_CANNOT_REPLACE',
        message: 'You cannot process replacement of your own assignment',
      });
    }
    if (
      assignment.status === AssignmentStatus.REPLACED ||
      assignment.status === AssignmentStatus.NO_SHOW
    ) {
      throw new BadRequestException(
        `Cannot replace assignment in status ${assignment.status}`,
      );
    }
    if (!assignment.guardId || shift.status === 'COMPLETED' || shift.status === 'CANCELLED') {
      throw new BadRequestException('Select a guard on a scheduled or active shift');
    }
    if (dto.replacementGuardId === assignment.guardId) {
      throw new BadRequestException('Replacement must be a different guard');
    }

    const replacement = await this.prisma.guardProfile.findFirst({
      where: {
        id: dto.replacementGuardId,
        organizationId: user.organizationId,
      },
      select: { id: true, status: true },
    });
    if (!replacement) {
      throw new BadRequestException(
        'Replacement guard is not in your organization',
      );
    }
    if (
      replacement.status === GuardStatus.ABSENT ||
      replacement.status === GuardStatus.SUSPENDED ||
      replacement.status === GuardStatus.TERMINATED
    ) {
      throw new BadRequestException({
        error: 'GUARD_STATUS_BLOCKS_DUTY',
        message: `Guard status ${replacement.status} cannot take this shift`,
      });
    }

    const activeAtSite = await this.prisma.guardDeployment.findFirst({
      where: {
        organizationId: user.organizationId,
        guardId: replacement.id,
        siteId: shift.siteId,
        status: DeploymentStatus.ACTIVE,
      },
      select: { id: true },
    });
    if (!activeAtSite && !(await this.relief(shift.siteId, user)).includes(replacement.id)) {
      throw new BadRequestException({
        error: 'REPLACEMENT_NOT_DEPLOYED_AT_SITE',
        message:
          'Replacement must be deployed or registered as an off guard at this site',
      });
    }

    const already = await this.prisma.shiftAssignment.findFirst({
      where: { shiftId: shift.id, guardId: replacement.id },
    });
    if (
      already &&
      (already.status === AssignmentStatus.ASSIGNED ||
        already.status === AssignmentStatus.CONFIRMED)
    ) {
      throw new BadRequestException(
        'Replacement guard is already on this shift',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      const keys = localDateKeys(shift.startAt.getTime(), shift.endAt.getTime(), dto.utcOffsetMinutes ?? 0);
      const off = await tx.guardOffDay.findFirst({ where: {
        guardId: replacement.id, date: { in: keys.map(key => new Date(key)) },
      } });
      if (off) throw new BadRequestException('Replacement guard is off during this shift');
      const conflict = await tx.shiftAssignment.findFirst({ where: {
        guardId: replacement.id, status: { not: AssignmentStatus.REPLACED },
        shift: { status: { not: 'CANCELLED' }, startAt: { lt: shift.endAt }, endAt: { gt: shift.startAt } },
      } });
      if (conflict) throw new BadRequestException('Replacement guard already has an overlapping shift');
      const changed = await tx.shiftAssignment.updateMany({
        where: { id: assignment.id, status: assignment.status },
        data: { status: AssignmentStatus.REPLACED },
      });
      if (!changed.count) throw new BadRequestException('Assignment changed. Refresh the roster.');
      if (already) {
        await tx.shiftAssignment.update({
          where: { id: already.id },
          data: {
            status: AssignmentStatus.ASSIGNED,
            supervisorId: user.id,
            assignedAt: new Date(),
          },
        });
      } else {
        await tx.shiftAssignment.create({
          data: {
            shiftId: shift.id,
            guardId: replacement.id,
            supervisorId: user.id,
            status: AssignmentStatus.ASSIGNED,
          },
        });
      }
    }, { isolationLevel: 'Serializable' });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'shift.assignment.replaced',
      resourceType: 'ShiftAssignment',
      resourceId: assignment.id,
      after: {
        shiftId: shift.id,
        fromGuardId: assignment.guardId,
        toGuardId: replacement.id,
      },
    });

    return this.reload(shift.id, user);
  }

  private async loadAssignment(
    shiftId: string,
    assignmentId: string,
    user: AuthUser,
  ) {
    const shift = await this.prisma.shift.findFirst({
      where: { id: shiftId, organizationId: user.organizationId },
      include: {
        assignments: {
          include: {
            guard: { select: { id: true, employeeNumber: true, userId: true } },
            employee: {
              select: { id: true, fullName: true, employeeNumber: true },
            },
          },
        },
      },
    });
    if (!shift) throw new NotFoundException('Shift not found');
    assertSiteAccess(user, shift.siteId);
    const assignment = shift.assignments.find((a) => a.id === assignmentId);
    if (!assignment) throw new NotFoundException('Assignment not found');
    return { shift, assignment };
  }

  private async reload(shiftId: string, user: AuthUser): Promise<ShiftResponseDto> {
    const shift = await this.prisma.shift.findFirst({
      where: { id: shiftId, organizationId: user.organizationId },
      include: {
        assignments: {
          include: {
            guard: { select: { id: true, employeeNumber: true, userId: true } },
            employee: {
              select: { id: true, fullName: true, employeeNumber: true },
            },
          },
        },
      },
    });
    if (!shift) throw new NotFoundException('Shift not found');
    return this.toDto(shift);
  }

  private toDto(s: {
    id: string;
    siteId: string;
    name: string;
    startAt: Date;
    endAt: Date;
    status: ShiftResponseDto['status'];
    durationHours?: number | null;
    alertnessFrequencyMinutes?: number | null;
    instructions?: string | null;
    assignments?: Array<{
      id: string;
      guardId: string | null;
      employeeId?: string | null;
      supervisorId: string | null;
      status: string;
      assignedAt: Date;
      guard?: { employeeNumber: string } | null;
      employee?: {
        id: string;
        fullName: string;
        employeeNumber: string;
      } | null;
    }>;
  }): ShiftResponseDto {
    return {
      id: s.id,
      siteId: s.siteId,
      name: s.name,
      startAt: s.startAt,
      endAt: s.endAt,
      status: s.status,
      durationHours: s.durationHours ?? shiftDurationHours(s.startAt, s.endAt),
      alertnessFrequencyMinutes: s.alertnessFrequencyMinutes ?? null,
      instructions: s.instructions ?? null,
      assignments: (s.assignments ?? []).map((a) => ({
        id: a.id,
        guardId: a.guardId,
        employeeId: a.employeeId ?? null,
        employeeNumber:
          a.guard?.employeeNumber ?? a.employee?.employeeNumber ?? null,
        fullName: a.employee?.fullName ?? null,
        status: a.status,
        supervisorId: a.supervisorId,
        assignedAt: a.assignedAt,
      })),
    };
  }
}
