import {
  BadRequestException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService, AuthUser } from '@pssms/shared';
import { AuditService } from '@pssms/audit';
import { MAX_OFF_DAYS_PER_MONTH } from './shift-policy';
import {
  BulkOffDayResultDto,
  OffDayResponseDto,
  SetOffDaysBulkDto,
  SetOffDaysDto,
} from '../presentation/dto/operations.dto';

const MONTH_KEY = /^(\d{4})-(\d{2})$/;

function errorMessage(err: unknown): string {
  if (err instanceof HttpException) {
    const response = err.getResponse();
    if (typeof response === 'string') return response;
    if (response && typeof response === 'object') {
      const message = (response as { message?: unknown }).message;
      if (Array.isArray(message)) return message.join('; ');
      if (typeof message === 'string') return message;
    }
    return err.message;
  }
  return err instanceof Error ? err.message : 'Unknown error';
}

/** Midnight UTC for a day in the given month. */
function utcDay(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

/**
 * Marekebisho #5 — dated off days for guards, at most 4 per calendar month.
 * The roster already refuses to place a guard on a shift that overlaps one.
 */
@Injectable()
export class OffDaysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(
    user: AuthUser,
    month: string,
    guardId?: string,
  ): Promise<OffDayResponseDto[]> {
    const { year, monthNo } = this.parseMonth(month);
    const rows = await this.prisma.guardOffDay.findMany({
      where: {
        organizationId: user.organizationId,
        ...(guardId ? { guardId } : {}),
        date: {
          gte: utcDay(year, monthNo, 1),
          lt: utcDay(year, monthNo + 1, 1),
        },
      },
      include: { guard: { select: { employeeNumber: true } } },
      orderBy: [{ date: 'asc' }],
    });
    return rows.map((r) => ({
      id: r.id,
      guardId: r.guardId,
      employeeNumber: r.guard.employeeNumber,
      date: r.date.toISOString().slice(0, 10),
      note: r.note,
    }));
  }

  /**
   * Replaces the guard's off days for one month with the given days.
   * Idempotent: re-submitting the same list changes nothing.
   */
  async setMonth(
    dto: SetOffDaysDto,
    user: AuthUser,
  ): Promise<OffDayResponseDto[]> {
    const { year, monthNo } = this.parseMonth(dto.month);
    const days = [...new Set(dto.days ?? [])].sort((a, b) => a - b);
    if (days.length > MAX_OFF_DAYS_PER_MONTH) {
      throw new BadRequestException({
        error: 'TOO_MANY_OFF_DAYS',
        message: `At most ${MAX_OFF_DAYS_PER_MONTH} off days per guard per month`,
      });
    }
    const daysInMonth = new Date(Date.UTC(year, monthNo, 0)).getUTCDate();
    const invalid = days.filter((d) => !Number.isInteger(d) || d < 1 || d > daysInMonth);
    if (invalid.length > 0) {
      throw new BadRequestException({
        error: 'INVALID_OFF_DAY',
        message: `Days must be 1..${daysInMonth} for ${dto.month}`,
      });
    }

    const guard = await this.prisma.guardProfile.findFirst({
      where: { id: dto.guardId, organizationId: user.organizationId },
      select: { id: true, employeeNumber: true },
    });
    if (!guard) throw new NotFoundException('Guard not found');

    const existing = await this.prisma.guardOffDay.findMany({
      where: {
        guardId: guard.id,
        date: {
          gte: utcDay(year, monthNo, 1),
          lt: utcDay(year, monthNo + 1, 1),
        },
      },
      select: { id: true, date: true },
    });
    const wanted = new Set(
      days.map((d) => utcDay(year, monthNo, d).toISOString().slice(0, 10)),
    );
    const existingKeys = new Map(
      existing.map((e) => [e.date.toISOString().slice(0, 10), e.id]),
    );
    const toDelete = existing
      .filter((e) => !wanted.has(e.date.toISOString().slice(0, 10)))
      .map((e) => e.id);
    const toCreate = days.filter(
      (d) => !existingKeys.has(utcDay(year, monthNo, d).toISOString().slice(0, 10)),
    );

    await this.prisma.$transaction(async (tx) => {
      if (toDelete.length > 0) {
        await tx.guardOffDay.deleteMany({ where: { id: { in: toDelete } } });
      }
      for (const day of toCreate) {
        await tx.guardOffDay.create({
          data: {
            organizationId: user.organizationId,
            guardId: guard.id,
            date: utcDay(year, monthNo, day),
            note: dto.note,
            createdBy: user.id,
          },
        });
      }
    });

    if (toCreate.length > 0 || toDelete.length > 0) {
      await this.audit.record({
        organizationId: user.organizationId,
        actorId: user.id,
        action: 'guard.off_days.set',
        resourceType: 'GuardProfile',
        resourceId: guard.id,
        before: { month: dto.month, days: existing.map((e) => e.date) },
        after: { month: dto.month, days },
      });
    }

    return this.list(user, dto.month, guard.id);
  }

  /**
   * Apply the same off days to several guards. Each guard keeps its own
   * transaction and audit row; one bad guard does not abort the rest.
   */
  async setMonthBulk(
    dto: SetOffDaysBulkDto,
    user: AuthUser,
  ): Promise<BulkOffDayResultDto[]> {
    const guardIds = [...new Set(dto.guardIds ?? [])];
    if (guardIds.length === 0) {
      throw new BadRequestException({
        error: 'NO_GUARDS_SELECTED',
        message: 'Select at least one guard',
      });
    }
    if (guardIds.length > 200) {
      throw new BadRequestException({
        error: 'TOO_MANY_GUARDS',
        message: 'Apply off days to at most 200 guards at a time',
      });
    }

    const { year, monthNo } = this.parseMonth(dto.month);
    const days = [...new Set(dto.days ?? [])].sort((a, b) => a - b);
    if (days.length > MAX_OFF_DAYS_PER_MONTH) {
      throw new BadRequestException({
        error: 'TOO_MANY_OFF_DAYS',
        message: `At most ${MAX_OFF_DAYS_PER_MONTH} off days per guard per month`,
      });
    }
    const daysInMonth = new Date(Date.UTC(year, monthNo, 0)).getUTCDate();
    const invalid = days.filter(
      (d) => !Number.isInteger(d) || d < 1 || d > daysInMonth,
    );
    if (invalid.length > 0) {
      throw new BadRequestException({
        error: 'INVALID_OFF_DAY',
        message: `Days must be 1..${daysInMonth} for ${dto.month}`,
      });
    }

    const guards = await this.prisma.guardProfile.findMany({
      where: { id: { in: guardIds }, organizationId: user.organizationId },
      select: { id: true, employeeNumber: true },
    });
    const employeeNumberById = new Map(
      guards.map((g) => [g.id, g.employeeNumber] as const),
    );

    const results: BulkOffDayResultDto[] = [];
    for (const guardId of guardIds) {
      const employeeNumber = employeeNumberById.get(guardId) ?? null;
      try {
        await this.setMonth(
          { guardId, month: dto.month, days, note: dto.note },
          user,
        );
        results.push({ guardId, employeeNumber, days });
      } catch (err) {
        results.push({
          guardId,
          employeeNumber,
          days,
          error: errorMessage(err),
        });
      }
    }
    return results;
  }

  async remove(id: string, user: AuthUser): Promise<{ deleted: true }> {
    const row = await this.prisma.guardOffDay.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    if (!row) throw new NotFoundException('Off day not found');
    await this.prisma.guardOffDay.delete({ where: { id: row.id } });
    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'guard.off_day.removed',
      resourceType: 'GuardProfile',
      resourceId: row.guardId,
      before: { date: row.date },
    });
    return { deleted: true };
  }

  private parseMonth(month: string): { year: number; monthNo: number } {
    const m = MONTH_KEY.exec(month ?? '');
    if (!m) {
      throw new BadRequestException({
        error: 'INVALID_MONTH',
        message: 'month must be YYYY-MM',
      });
    }
    const year = Number(m[1]);
    const monthNo = Number(m[2]);
    if (monthNo < 1 || monthNo > 12) {
      throw new BadRequestException({
        error: 'INVALID_MONTH',
        message: 'month must be YYYY-MM',
      });
    }
    return { year, monthNo };
  }
}
