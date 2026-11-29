import {
  BadRequestException,
  ForbiddenException,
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
  ReplaceShiftAssignmentDto,
  ShiftResponseDto,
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
      const offDays = await this.prisma.guardOffDay.findMany({
        where: {
          guardId: { in: uniqueGuardIds },
          date: { gte: startAt, lte: endAt },
        },
        select: { date: true, guard: { select: { employeeNumber: true } } },
      });
      if (offDays.length > 0) {
        const who = [
          ...new Set(offDays.map((o) => o.guard.employeeNumber)),
        ].join(', ');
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
    if (!activeAtSite) {
      throw new BadRequestException({
        error: 'REPLACEMENT_NOT_DEPLOYED_AT_SITE',
        message:
          'Replacement must have an ACTIVE deployment at this shift site',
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
      await tx.shiftAssignment.update({
        where: { id: assignment.id },
        data: { status: AssignmentStatus.REPLACED },
      });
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
    });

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
