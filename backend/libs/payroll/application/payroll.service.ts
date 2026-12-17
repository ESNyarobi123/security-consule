import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EmployeeStatus,
  PayrollCycleStatus,
  PayrollDueAlertStatus,
  PayrollTenantType,
  Prisma,
} from '@prisma/client';
import {
  PrismaService,
  AuthUser,
  calculatePayslip,
  attendanceHours,
  PayrollRules,
  PayslipLineItem,
  resolvePayrollRules,
  unpaidLeaveDeduction,
} from '@pssms/shared';
import { AuditService } from '@pssms/audit';
import { ApprovalsService } from '@pssms/approvals';
import { SalaryService, SelfEmployeeService, EssService } from '@pssms/workforce';
import type { EssApplyLeaveDto } from '@pssms/workforce';
import { EmployeeLoansService } from '@pssms/employee-loans';
import { CustomerSalaryService } from './customer-salary.service';
import { PayrollDueService } from './payroll-due.service';
import {
  CreatePayrollCycleDto,
  MarkPayrollPaidDto,
  PayrollCycleResponseDto,
  UpdatePayrollCycleDto,
  PayrollPortalReportDto,
  PayrollTenantPackDto,
  MyPayslipResponseDto,
  PayslipSnapshotResponseDto,
} from '../presentation/dto/payroll.dto';

const IMMUTABLE_STATUSES: PayrollCycleStatus[] = [
  PayrollCycleStatus.APPROVED,
  PayrollCycleStatus.PAID,
];

const ALLOWANCE_LABELS: Record<string, string> = {
  TRANSPORT: 'Transport allowance',
  RISK: 'Risk allowance',
  SITE: 'Site allowance',
  HOUSING: 'Housing allowance',
  MEAL: 'Meal allowance',
};

const PAYROLL_RESOURCE = 'PayrollCycle';

/** Mon–Fri (UTC) — customer-facing payroll uses a standard working week. */
function isWorkingDay(date: Date): boolean {
  const day = date.getUTCDay();
  return day !== 0 && day !== 6;
}

function isWorkingDayKey(dayKey: string): boolean {
  const parsed = new Date(`${dayKey}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && isWorkingDay(parsed);
}

function countWorkingDays(from: Date, to: Date): number {
  const start = Date.UTC(
    from.getUTCFullYear(),
    from.getUTCMonth(),
    from.getUTCDate(),
  );
  const end = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
  if (end < start) return 0;
  let days = 0;
  for (let t = start; t <= end; t += 86_400_000) {
    if (isWorkingDay(new Date(t))) days += 1;
  }
  return days;
}

function buildReadinessNotes(
  skippedCount: number,
  missingBankRefs: number,
  missingMobileRefs: number,
): string[] {
  const notes: string[] = [];
  if (skippedCount > 0) {
    notes.push(
      `${skippedCount} active employee(s) have no salary assignment for this period and would be skipped. Add an active salary assignment before generating.`,
    );
  }
  if (missingBankRefs > 0) {
    notes.push(
      `${missingBankRefs} employee(s) have no bank account reference — they will be omitted from the bank file.`,
    );
  }
  if (missingMobileRefs > 0) {
    notes.push(
      `${missingMobileRefs} employee(s) have no mobile money reference — they will be omitted from the mobile money file.`,
    );
  }
  return notes;
}


@Injectable()
export class PayrollService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly approvals: ApprovalsService,
    private readonly salary: SalaryService,
    private readonly loans: EmployeeLoansService,
    private readonly customerSalary: CustomerSalaryService,
    private readonly payrollDue: PayrollDueService,
    private readonly selfEmployee: SelfEmployeeService,
    private readonly ess: EssService,
  ) {}

  async createCycle(
    dto: CreatePayrollCycleDto,
    user: AuthUser,
  ): Promise<PayrollCycleResponseDto> {
    const ruleVersion = await this.prisma.payrollRuleVersion.findFirst({
      where: {
        organizationId: user.organizationId,
        isCurrent: true,
      },
    });
    if (!ruleVersion) {
      throw new BadRequestException('No current payroll rule version configured');
    }

    const tenantType = dto.tenantType ?? PayrollTenantType.INTERNAL_COMPANY;
    let customerCode: string | undefined;
    if (tenantType === PayrollTenantType.CUSTOMER_MANAGED_PAYROLL) {
      if (!dto.customerId) {
        throw new BadRequestException('CUSTOMER_REQUIRED_FOR_CUSTOMER_PAYROLL');
      }
      const customer = await this.prisma.customer.findFirst({
        where: {
          id: dto.customerId,
          organizationId: user.organizationId,
          isActive: true,
        },
      });
      if (!customer) {
        throw new BadRequestException('INVALID_CUSTOMER');
      }
      customerCode = customer.code;
    } else if (dto.customerId) {
      throw new BadRequestException('CUSTOMER_ID_NOT_ALLOWED_FOR_INTERNAL_PAYROLL');
    }

    const periodKey = dto.periodStart.slice(0, 7).replace(/-/g, '');
    const cycleCode =
      tenantType === PayrollTenantType.CUSTOMER_MANAGED_PAYROLL && customerCode
        ? `CPAY-${customerCode}-${periodKey}`
        : `PAY-${periodKey}`;
    const exists = await this.prisma.payrollCycle.findFirst({
      where: { organizationId: user.organizationId, cycleCode },
    });
    if (exists) throw new BadRequestException('Cycle for period already exists');

    const cycle = await this.prisma.payrollCycle.create({
      data: {
        organizationId: user.organizationId,
        tenantType,
        customerId:
          tenantType === PayrollTenantType.CUSTOMER_MANAGED_PAYROLL
            ? dto.customerId
            : null,
        cycleCode,
        periodStart: new Date(dto.periodStart),
        periodEnd: new Date(dto.periodEnd),
        ruleVersionId: ruleVersion.id,
        createdBy: user.id,
      },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'payroll.cycle.created',
      resourceType: 'PayrollCycle',
      resourceId: cycle.id,
      after: cycle,
    });

    return this.toCycleDto(cycle);
  }

  async updateCycle(
    id: string,
    dto: UpdatePayrollCycleDto,
    user: AuthUser,
  ): Promise<PayrollCycleResponseDto> {
    const cycle = await this.getCycleOrThrow(id, user.organizationId);
    if (
      IMMUTABLE_STATUSES.includes(cycle.status) ||
      cycle.status === PayrollCycleStatus.PENDING_APPROVAL
    ) {
      throw new BadRequestException({
        error: 'PAYROLL_NOT_EDITABLE',
        message: `Cannot edit a ${cycle.status} payroll cycle`,
      });
    }
    const payslips = await this.prisma.payslipSnapshot.count({
      where: { cycleId: id },
    });
    if (payslips > 0) {
      throw new BadRequestException({
        error: 'PAYROLL_HAS_PAYSLIPS',
        message:
          'This cycle already has payslips. Delete or regenerate payslips before changing the period.',
      });
    }
    const periodStart = dto.periodStart
      ? new Date(dto.periodStart)
      : cycle.periodStart;
    const periodEnd = dto.periodEnd ? new Date(dto.periodEnd) : cycle.periodEnd;
    if (periodEnd < periodStart) {
      throw new BadRequestException('periodEnd must be on or after periodStart');
    }
    const updated = await this.prisma.payrollCycle.update({
      where: { id },
      data: {
        ...(dto.periodStart !== undefined ? { periodStart } : {}),
        ...(dto.periodEnd !== undefined ? { periodEnd } : {}),
      },
    });
    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'payroll.cycle.updated',
      resourceType: 'PayrollCycle',
      resourceId: id,
      before: cycle,
      after: updated,
    });
    return this.toCycleDto(updated);
  }

  async removeCycle(
    id: string,
    user: AuthUser,
  ): Promise<{ deleted: true; id: string }> {
    const cycle = await this.getCycleOrThrow(id, user.organizationId);
    if (IMMUTABLE_STATUSES.includes(cycle.status)) {
      throw new ForbiddenException({
        error: 'PAYROLL_IMMUTABLE',
        message: `Cannot delete an ${cycle.status} payroll cycle`,
      });
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.payrollDueAlert.deleteMany({ where: { payrollCycleId: id } });
      await tx.payslipSnapshot.deleteMany({ where: { cycleId: id } });
      await tx.payrollCycle.delete({ where: { id } });
    });
    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'payroll.cycle.deleted',
      resourceType: 'PayrollCycle',
      resourceId: id,
      before: cycle,
    });
    return { deleted: true, id };
  }

  async generatePayslips(
    cycleId: string,
    user: AuthUser,
  ): Promise<PayslipSnapshotResponseDto[]> {
    const cycle = await this.getCycleOrThrow(cycleId, user.organizationId);
    if (cycle.status === PayrollCycleStatus.PENDING_APPROVAL) {
      throw new BadRequestException({
        error: 'PAYROLL_PENDING_APPROVAL',
        message:
          'This cycle is awaiting approval. Reject it back to draft before regenerating payslips.',
      });
    }
    if (IMMUTABLE_STATUSES.includes(cycle.status)) {
      throw new ForbiddenException('Cannot regenerate approved/paid payroll');
    }

    await this.prisma.payslipSnapshot.deleteMany({ where: { cycleId } });

    const ruleVersion = await this.prisma.payrollRuleVersion.findUniqueOrThrow({
      where: { id: cycle.ruleVersionId },
    });
    const rules = resolvePayrollRules(
      ruleVersion.rules as unknown as PayrollRules,
    );

    if (cycle.tenantType === PayrollTenantType.CUSTOMER_MANAGED_PAYROLL) {
      return this.generateCustomerPayslips(cycle, user, rules, ruleVersion.id);
    }

    const employees = await this.prisma.employee.findMany({
      where: {
        organizationId: user.organizationId,
        status: EmployeeStatus.ACTIVE,
      },
    });

    const snapshots: PayslipSnapshotResponseDto[] = [];

    for (const employee of employees) {
      const salaryAssignment = await this.salary.getActiveForEmployee(
        employee.id,
        user.organizationId,
        cycle.periodEnd,
      );
      if (!salaryAssignment) continue;

      const inputsSnapshot = await this.snapshotPayrollInputs(
        employee,
        Number(salaryAssignment.basicSalary),
        cycle.periodStart,
        cycle.periodEnd,
        rules,
      );

      const allowanceItems: PayslipLineItem[] = [];
      const allowancesRaw = salaryAssignment.allowances as Record<
        string,
        number
      > | null;
      if (allowancesRaw) {
        for (const [code, amount] of Object.entries(allowancesRaw)) {
          if (code === 'SITE') continue;
          allowanceItems.push({
            code,
            label: ALLOWANCE_LABELS[code] ?? code.replace(/_/g, ' '),
            amount,
            type: 'EARNING',
          });
        }
      }

      const siteAmount =
        allowancesRaw?.SITE != null
          ? Number(allowancesRaw.SITE)
          : inputsSnapshot.siteAllowance;
      if (siteAmount > 0) {
        allowanceItems.push({
          code: 'SITE',
          label: inputsSnapshot.siteName
            ? `Site allowance (${inputsSnapshot.siteName})`
            : 'Site allowance',
          amount: siteAmount,
          type: 'EARNING',
        });
      }

      const otherEarnings: PayslipLineItem[] = [];
      if (inputsSnapshot.alertnessBonus > 0) {
        otherEarnings.push({
          code: 'ALERTNESS_BONUS',
          label: `Alertness bonus (${inputsSnapshot.alertnessConfirmed} confirmed)`,
          amount: inputsSnapshot.alertnessBonus,
          type: 'EARNING',
        });
      }

      const otherDeductions: PayslipLineItem[] = [];
      if (inputsSnapshot.alertnessPenalty > 0) {
        otherDeductions.push({
          code: 'ALERTNESS_PENALTY',
          label: `Alertness penalty (${inputsSnapshot.alertnessMissed} missed, ${inputsSnapshot.alertnessLate} late)`,
          amount: inputsSnapshot.alertnessPenalty,
          type: 'DEDUCTION',
        });
      }
      if (inputsSnapshot.unpaidLeaveDeduction > 0) {
        otherDeductions.push({
          code: 'UNPAID_LEAVE',
          label: `Unpaid leave (${inputsSnapshot.unpaidLeaveDays} days)`,
          amount: inputsSnapshot.unpaidLeaveDeduction,
          type: 'DEDUCTION',
        });
      }

      const dueInstallments = await this.loans.getDueInstallmentsForEmployee(
        employee.id,
        user.organizationId,
        cycle.periodEnd,
      );
      const loanDeductions: PayslipLineItem[] = dueInstallments.map((i) => ({
        code: `LOAN-${i.loan.loanNumber}`,
        label: `${i.loan.loanType.replace(/_/g, ' ')} #${i.installmentNumber}`,
        amount: Number(i.amountDue),
        type: 'DEDUCTION' as const,
      }));

      const calc = calculatePayslip({
        basicSalary: Number(salaryAssignment.basicSalary),
        hoursWorked: inputsSnapshot.totalHours,
        hourlyRate: salaryAssignment.hourlyRate
          ? Number(salaryAssignment.hourlyRate)
          : undefined,
        allowances: allowanceItems,
        loanDeductions,
        otherEarnings,
        otherDeductions,
        rules,
      });

      const allDeductions = calc.lines.filter((l) => l.type === 'DEDUCTION');

      const snapshot = await this.prisma.payslipSnapshot.create({
        data: {
          organizationId: user.organizationId,
          cycleId,
          employeeId: employee.id,
          employeeNumber: employee.employeeNumber,
          employeeName: employee.fullName,
          inputsSnapshot: inputsSnapshot as unknown as Prisma.InputJsonValue,
          allowancesSnapshot: allowanceItems as unknown as Prisma.InputJsonValue,
          deductionsSnapshot: allDeductions as unknown as Prisma.InputJsonValue,
          calculationResult: calc as unknown as Prisma.InputJsonValue,
          grossPay: new Prisma.Decimal(calc.grossPay),
          totalDeductions: new Prisma.Decimal(calc.totalDeductions),
          netPay: new Prisma.Decimal(calc.netPay),
          ruleVersionId: ruleVersion.id,
          createdBy: user.id,
        },
      });

      snapshots.push(this.toPayslipDto(snapshot));
    }

    await this.prisma.payrollCycle.update({
      where: { id: cycleId },
      data: {
        status: PayrollCycleStatus.CALCULATED,
        reviewedBy: user.id,
      },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'payroll.generated',
      resourceType: 'PayrollCycle',
      resourceId: cycleId,
      after: { payslipCount: snapshots.length },
    });

    return snapshots;
  }

  async submitForApproval(cycleId: string, user: AuthUser) {
    const cycle = await this.getCycleOrThrow(cycleId, user.organizationId);
    if (cycle.status !== PayrollCycleStatus.CALCULATED) {
      throw new BadRequestException('Cycle must be CALCULATED before approval');
    }

    const approval = await this.approvals.start(
      {
        workflowCode: 'payroll-approval',
        resourceType: 'PayrollCycle',
        resourceId: cycleId,
      },
      user,
    );

    const updated = await this.prisma.payrollCycle.update({
      where: { id: cycleId },
      data: {
        status: PayrollCycleStatus.PENDING_APPROVAL,
        approvalInstanceId: approval.id,
      },
    });

    return this.toCycleDto(updated);
  }

  async approveCycle(cycleId: string, user: AuthUser) {
    const cycle = await this.getCycleOrThrow(cycleId, user.organizationId);
    if (!cycle.approvalInstanceId) {
      throw new BadRequestException('Not submitted for approval');
    }
    if (cycle.status !== PayrollCycleStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Cycle is not pending approval');
    }
    this.assertNotCreator(cycle.createdBy, user);

    const approval = await this.approvals.act(
      cycle.approvalInstanceId,
      { decision: 'APPROVE' },
      user,
    );

    if (approval.status !== 'APPROVED') {
      await this.audit.record({
        organizationId: user.organizationId,
        actorId: user.id,
        action: 'payroll.approval_step',
        resourceType: PAYROLL_RESOURCE,
        resourceId: cycleId,
        after: {
          approvalStatus: approval.status,
          currentStepOrder: approval.currentStepOrder,
        },
      });
      return this.toCycleDto(cycle);
    }

    const updated = await this.prisma.payrollCycle.update({
      where: { id: cycleId },
      data: {
        status: PayrollCycleStatus.APPROVED,
        approvedBy: user.id,
      },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'payroll.approved',
      resourceType: PAYROLL_RESOURCE,
      resourceId: cycleId,
      after: updated,
    });

    return this.toCycleDto(updated);
  }

  async markPaid(
    cycleId: string,
    dto: MarkPayrollPaidDto,
    user: AuthUser,
  ) {
    const cycle = await this.getCycleOrThrow(cycleId, user.organizationId);
    if (cycle.status !== PayrollCycleStatus.APPROVED) {
      throw new BadRequestException('Cycle must be APPROVED before payment');
    }

    await this.payrollDue.assertCustomerPayrollPayAllowed(cycle, user);

    const payslips = await this.prisma.payslipSnapshot.findMany({
      where: { cycleId },
    });

    for (const payslip of payslips) {
      if (!payslip.employeeId) continue;
      const deductions = payslip.deductionsSnapshot as unknown as PayslipLineItem[];
      const loanCodes = deductions
        .filter((d) => d.code.startsWith('LOAN-'))
        .map((d) => d.code.replace('LOAN-', ''));

      if (loanCodes.length > 0) {
        const installments = await this.prisma.loanInstallment.findMany({
          where: {
            status: 'PENDING',
            loan: {
              employeeId: payslip.employeeId,
              loanNumber: { in: loanCodes },
            },
          },
        });
        const loanIds = new Set<string>();
        for (const inst of installments) {
          loanIds.add(inst.loanId);
          await this.prisma.loanInstallment.update({
            where: { id: inst.id },
            data: {
              status: 'PAID',
              amountPaid: inst.amountDue,
              payslipSnapshotId: payslip.id,
              paidAt: new Date(),
            },
          });
        }
        for (const loanId of loanIds) {
          await this.loans.completeIfFullyPaid(
            loanId,
            user.organizationId,
            user.id,
          );
        }
      }
    }

    const updated = await this.prisma.payrollCycle.update({
      where: { id: cycleId },
      data: {
        status: PayrollCycleStatus.PAID,
        paidAt: new Date(),
        paymentReference: dto.paymentReference,
      },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'payroll.paid',
      resourceType: 'PayrollCycle',
      resourceId: cycleId,
      after: updated,
    });

    return this.toCycleDto(updated);
  }

  async listCycles(
    organizationId: string,
    filters?: { customerId?: string; tenantType?: PayrollTenantType },
  ): Promise<PayrollCycleResponseDto[]> {
    const rows = await this.prisma.payrollCycle.findMany({
      where: {
        organizationId,
        ...(filters?.customerId ? { customerId: filters.customerId } : {}),
        ...(filters?.tenantType ? { tenantType: filters.tenantType } : {}),
      },
      orderBy: { periodStart: 'desc' },
      take: 24,
    });
    return rows.map((c) => this.toCycleDto(c));
  }

  async listCustomerOptions(organizationId: string) {
    return this.prisma.customer.findMany({
      where: { organizationId, isActive: true },
      select: { id: true, code: true, name: true },
      orderBy: { name: 'asc' },
      take: 200,
    });
  }

  async listCyclesForCustomerPortal(user: AuthUser) {
    const customerId = this.requirePortalCustomerId(user);
    return this.listCycles(user.organizationId, {
      customerId,
      tenantType: PayrollTenantType.CUSTOMER_MANAGED_PAYROLL,
    });
  }

  async listPayslipsForCustomerPortal(
    cycleId: string,
    user: AuthUser,
  ): Promise<PayslipSnapshotResponseDto[]> {
    const customerId = this.requirePortalCustomerId(user);
    const cycle = await this.getCustomerCycleOrThrow(
      cycleId,
      user.organizationId,
      customerId,
    );
    return this.listPayslips(cycle.id, user.organizationId);
  }

  async getPayslipForCustomerPortal(payslipId: string, user: AuthUser) {
    const customerId = this.requirePortalCustomerId(user);
    const payslip = await this.prisma.payslipSnapshot.findFirst({
      where: { id: payslipId, organizationId: user.organizationId },
      include: { cycle: true },
    });
    if (!payslip?.cycle) throw new NotFoundException('Payslip not found');
    if (
      payslip.cycle.tenantType !== PayrollTenantType.CUSTOMER_MANAGED_PAYROLL ||
      payslip.cycle.customerId !== customerId
    ) {
      throw new NotFoundException('Payslip not found');
    }
    return this.toPayslipDto(payslip);
  }

  async listMyPayslipsForEmployee(user: AuthUser) {
    const customerId = this.requirePortalCustomerId(user);
    const emp = await this.prisma.customerEmployee.findFirst({
      where: { userId: user.id, customerId, organizationId: user.organizationId },
    });
    if (!emp) throw new NotFoundException('Employee profile not linked');

    const payslips = await this.prisma.payslipSnapshot.findMany({
      where: {
        organizationId: user.organizationId,
        customerEmployeeId: emp.id,
        cycle: {
          customerId,
          tenantType: PayrollTenantType.CUSTOMER_MANAGED_PAYROLL,
        },
      },
      include: { cycle: true },
      orderBy: { createdAt: 'desc' },
      take: 24,
    });
    return payslips.map((p) => this.toPayslipDto(p));
  }

  async listPayslips(
    cycleId: string,
    organizationId: string,
  ): Promise<PayslipSnapshotResponseDto[]> {
    await this.getCycleOrThrow(cycleId, organizationId);
    const rows = await this.prisma.payslipSnapshot.findMany({
      where: { cycleId, organizationId },
      orderBy: { employeeName: 'asc' },
    });
    return rows.map((p) => this.toPayslipDto(p));
  }

  async getPayslip(id: string, organizationId: string) {
    const payslip = await this.prisma.payslipSnapshot.findFirst({
      where: { id, organizationId },
    });
    if (!payslip) throw new NotFoundException('Payslip not found');
    return this.toPayslipDto(payslip);
  }

  /**
   * Pre-flight check for a cycle: which employees would be skipped because
   * they have no active salary assignment, and who is missing the bank/mobile
   * reference needed by the export files.
   *
   * Generation used to skip those employees with no explanation, which is why
   * payroll "looked like data was missing" after a run.
   */
  async getCycleReadiness(cycleId: string, user: AuthUser) {
    const cycle = await this.getCycleOrThrow(cycleId, user.organizationId);
    const asOf = cycle.periodEnd;

    if (cycle.tenantType === PayrollTenantType.CUSTOMER_MANAGED_PAYROLL) {
      if (!cycle.customerId) {
        return {
          tenantType: cycle.tenantType,
          eligible: 0,
          skipped: [],
          missingBankRefs: 0,
          missingMobileRefs: 0,
          generatedPayslips: 0,
          notes: ['Customer payroll cycle has no customer linked.'],
        };
      }
      const employees = await this.prisma.customerEmployee.findMany({
        where: {
          organizationId: user.organizationId,
          customerId: cycle.customerId,
          isActive: true,
        },
      });
      const skipped: Array<{
        employeeNumber: string;
        employeeName: string;
        reason: string;
      }> = [];
      let eligible = 0;
      let missingBankRefs = 0;
      let missingMobileRefs = 0;
      for (const ce of employees) {
        const salary = await this.customerSalary.getActiveForCustomerEmployee(
          ce.id,
          user.organizationId,
          asOf,
        );
        if (!salary) {
          skipped.push({
            employeeNumber: ce.employeeNumber ?? ce.id.slice(0, 8),
            employeeName: ce.fullName,
            reason: 'MISSING_SALARY_ASSIGNMENT',
          });
          continue;
        }
        eligible += 1;
        if (!ce.bankAccountRef) missingBankRefs += 1;
        if (!ce.mobileMoneyRef) missingMobileRefs += 1;
      }
      const generatedPayslips = await this.prisma.payslipSnapshot.count({
        where: { cycleId, organizationId: user.organizationId },
      });
      return {
        tenantType: cycle.tenantType,
        eligible,
        skipped,
        missingBankRefs,
        missingMobileRefs,
        generatedPayslips,
        notes: buildReadinessNotes(
          skipped.length,
          missingBankRefs,
          missingMobileRefs,
        ),
      };
    }

    const employees = await this.prisma.employee.findMany({
      where: {
        organizationId: user.organizationId,
        status: EmployeeStatus.ACTIVE,
      },
    });
    const skipped: Array<{
      employeeNumber: string;
      employeeName: string;
      reason: string;
    }> = [];
    let eligible = 0;
    let missingBankRefs = 0;
    let missingMobileRefs = 0;
    for (const employee of employees) {
      const salary = await this.salary.getActiveForEmployee(
        employee.id,
        user.organizationId,
        asOf,
      );
      if (!salary) {
        skipped.push({
          employeeNumber: employee.employeeNumber,
          employeeName: employee.fullName,
          reason: 'MISSING_SALARY_ASSIGNMENT',
        });
        continue;
      }
      eligible += 1;
      if (!employee.bankAccountRef) missingBankRefs += 1;
      if (!employee.mobileMoneyRef) missingMobileRefs += 1;
    }
    const generatedPayslips = await this.prisma.payslipSnapshot.count({
      where: { cycleId, organizationId: user.organizationId },
    });
    return {
      tenantType: cycle.tenantType,
      eligible,
      skipped,
      missingBankRefs,
      missingMobileRefs,
      generatedPayslips,
      notes: buildReadinessNotes(
        skipped.length,
        missingBankRefs,
        missingMobileRefs,
      ),
    };
  }

  async getRegister(cycleId: string, organizationId: string) {
    const cycle = await this.getCycleOrThrow(cycleId, organizationId);
    const payslips = await this.prisma.payslipSnapshot.findMany({
      where: { cycleId, organizationId },
      orderBy: { employeeName: 'asc' },
    });
    const rows = payslips.map((p) => ({
      employeeNumber: p.employeeNumber,
      employeeName: p.employeeName,
      grossPay: Number(p.grossPay),
      totalDeductions: Number(p.totalDeductions),
      netPay: Number(p.netPay),
      lines: (p.calculationResult as { lines?: PayslipLineItem[] })?.lines ?? [],
    }));
    const totals = rows.reduce(
      (acc, r) => ({
        grossPay: acc.grossPay + r.grossPay,
        totalDeductions: acc.totalDeductions + r.totalDeductions,
        netPay: acc.netPay + r.netPay,
      }),
      { grossPay: 0, totalDeductions: 0, netPay: 0 },
    );
    await this.audit.record({
      organizationId,
      actorId: null,
      action: 'payroll.register.viewed',
      resourceType: PAYROLL_RESOURCE,
      resourceId: cycleId,
      after: { headcount: rows.length },
    });
    return {
      cycle: this.toCycleDto(cycle),
      headcount: rows.length,
      totals,
      rows,
    };
  }

  async getLoanDeductionReport(cycleId: string, organizationId: string) {
    await this.getCycleOrThrow(cycleId, organizationId);
    const payslips = await this.prisma.payslipSnapshot.findMany({
      where: { cycleId, organizationId },
    });
    const rows: Array<{
      employeeNumber: string;
      employeeName: string;
      loanCode: string;
      label: string;
      amount: number;
    }> = [];
    for (const p of payslips) {
      const lines =
        (p.calculationResult as { lines?: PayslipLineItem[] })?.lines ?? [];
      for (const line of lines) {
        if (line.type === 'DEDUCTION' && line.code.startsWith('LOAN-')) {
          rows.push({
            employeeNumber: p.employeeNumber,
            employeeName: p.employeeName,
            loanCode: line.code,
            label: line.label,
            amount: line.amount,
          });
        }
      }
    }
    return {
      cycleId,
      rowCount: rows.length,
      totalDeductions: rows.reduce((s, r) => s + r.amount, 0),
      rows,
    };
  }

  async getStatutoryReport(cycleId: string, organizationId: string) {
    await this.getCycleOrThrow(cycleId, organizationId);
    const payslips = await this.prisma.payslipSnapshot.findMany({
      where: { cycleId, organizationId },
    });
    let nssfTotal = 0;
    let payeTotal = 0;
    const rows = payslips.map((p) => {
      const lines =
        (p.calculationResult as { lines?: PayslipLineItem[] })?.lines ?? [];
      const nssf = lines.find((l) => l.code === 'NSSF')?.amount ?? 0;
      const paye = lines.find((l) => l.code === 'PAYE')?.amount ?? 0;
      nssfTotal += nssf;
      payeTotal += paye;
      return {
        employeeNumber: p.employeeNumber,
        employeeName: p.employeeName,
        grossPay: Number(p.grossPay),
        nssf,
        paye,
      };
    });
    return {
      cycleId,
      headcount: rows.length,
      nssfTotal,
      payeTotal,
      rows,
      note: 'Simplified flat-rate statutory — full TRA/SDL/WCF deferred',
    };
  }

  async getApprovalReport(cycleId: string, organizationId: string) {
    const cycle = await this.getCycleOrThrow(cycleId, organizationId);
    let approvalSteps: unknown[] = [];
    if (cycle.approvalInstanceId) {
      const instance = await this.prisma.approvalInstance.findFirst({
        where: { id: cycle.approvalInstanceId, organizationId },
        include: {
          actions: { orderBy: { createdAt: 'asc' } },
          version: { include: { steps: { orderBy: { stepOrder: 'asc' } } } },
        },
      });
      if (instance) {
        approvalSteps = instance.actions.map((a) => ({
          stepOrder: a.stepOrder,
          decision: a.decision,
          actorId: a.actorId,
          actedAt: a.createdAt,
          remarks: a.remarks,
        }));
      }
    }
    return {
      cycle: this.toCycleDto(cycle),
      approvalInstanceId: cycle.approvalInstanceId,
      createdBy: cycle.createdBy,
      reviewedBy: cycle.reviewedBy,
      approvedBy: cycle.approvedBy,
      paidAt: cycle.paidAt,
      paymentReference: cycle.paymentReference,
      steps: approvalSteps,
    };
  }

  async exportBankFile(cycleId: string, organizationId: string, actorId: string) {
    const cycle = await this.getCycleOrThrow(cycleId, organizationId);
    if (
      cycle.status !== PayrollCycleStatus.APPROVED &&
      cycle.status !== PayrollCycleStatus.PAID
    ) {
      throw new BadRequestException(
        'Bank file only available for approved or paid cycles',
      );
    }
    const payslips = await this.prisma.payslipSnapshot.findMany({
      where: { cycleId, organizationId },
      orderBy: { employeeName: 'asc' },
    });
    const employeeIds = payslips
      .map((p) => p.employeeId)
      .filter((id): id is string => !!id);
    const customerEmployeeIds = payslips
      .map((p) => p.customerEmployeeId)
      .filter((id): id is string => !!id);
    const employees = await this.prisma.employee.findMany({
      where: { id: { in: employeeIds } },
      select: {
        id: true,
        bankAccountRef: true,
        bankName: true,
        employeeNumber: true,
      },
    });
    const customerEmployees = await this.prisma.customerEmployee.findMany({
      where: { id: { in: customerEmployeeIds } },
      select: {
        id: true,
        bankAccountRef: true,
        bankName: true,
      },
    });
    const empMap = new Map(employees.map((e) => [e.id, e]));
    const ceMap = new Map(customerEmployees.map((e) => [e.id, e]));
    const rows = payslips.map((p) => {
      const emp = p.employeeId ? empMap.get(p.employeeId) : undefined;
      const ce = p.customerEmployeeId
        ? ceMap.get(p.customerEmployeeId)
        : undefined;
      return {
        employeeNumber: p.employeeNumber,
        employeeName: p.employeeName,
        bankName: emp?.bankName ?? ce?.bankName ?? '',
        bankAccountRef: emp?.bankAccountRef ?? ce?.bankAccountRef ?? '',
        netPay: Number(p.netPay),
        currency: 'TZS',
      };
    });
    const csv = this.toCsv(
      ['employeeNumber', 'employeeName', 'bankName', 'bankAccountRef', 'netPay', 'currency'],
      rows.map((r) => [
        r.employeeNumber,
        r.employeeName,
        r.bankName,
        r.bankAccountRef,
        String(r.netPay),
        r.currency,
      ]),
    );
    await this.audit.record({
      organizationId,
      actorId,
      action: 'payroll.export.bank_file',
      resourceType: PAYROLL_RESOURCE,
      resourceId: cycleId,
      after: { rowCount: rows.length },
    });
    return { filename: `${cycle.cycleCode}-bank.csv`, contentType: 'text/csv', csv, rows };
  }

  async exportMobileMoneyFile(
    cycleId: string,
    organizationId: string,
    actorId: string,
  ) {
    const cycle = await this.getCycleOrThrow(cycleId, organizationId);
    if (
      cycle.status !== PayrollCycleStatus.APPROVED &&
      cycle.status !== PayrollCycleStatus.PAID
    ) {
      throw new BadRequestException(
        'Mobile money file only available for approved or paid cycles',
      );
    }
    const payslips = await this.prisma.payslipSnapshot.findMany({
      where: { cycleId, organizationId },
      orderBy: { employeeName: 'asc' },
    });
    const employeeIds = payslips
      .map((p) => p.employeeId)
      .filter((id): id is string => !!id);
    const customerEmployeeIds = payslips
      .map((p) => p.customerEmployeeId)
      .filter((id): id is string => !!id);
    const employees = await this.prisma.employee.findMany({
      where: { id: { in: employeeIds } },
      select: {
        id: true,
        phone: true,
        mobileMoneyRef: true,
        mobileMoneyProvider: true,
      },
    });
    const customerEmployees = await this.prisma.customerEmployee.findMany({
      where: { id: { in: customerEmployeeIds } },
      select: {
        id: true,
        phone: true,
        mobileMoneyRef: true,
        mobileMoneyProvider: true,
      },
    });
    const empMap = new Map(employees.map((e) => [e.id, e]));
    const ceMap = new Map(customerEmployees.map((e) => [e.id, e]));
    const rows = payslips.map((p) => {
      const emp = p.employeeId ? empMap.get(p.employeeId) : undefined;
      const ce = p.customerEmployeeId
        ? ceMap.get(p.customerEmployeeId)
        : undefined;
      return {
        employeeNumber: p.employeeNumber,
        employeeName: p.employeeName,
        provider:
          emp?.mobileMoneyProvider ?? ce?.mobileMoneyProvider ?? 'MOBILE',
        mobileRef:
          emp?.mobileMoneyRef ??
          emp?.phone ??
          ce?.mobileMoneyRef ??
          ce?.phone ??
          '',
        netPay: Number(p.netPay),
        currency: 'TZS',
      };
    });
    const csv = this.toCsv(
      ['employeeNumber', 'employeeName', 'provider', 'mobileRef', 'netPay', 'currency'],
      rows.map((r) => [
        r.employeeNumber,
        r.employeeName,
        r.provider,
        r.mobileRef,
        String(r.netPay),
        r.currency,
      ]),
    );
    await this.audit.record({
      organizationId,
      actorId,
      action: 'payroll.export.mobile_money_file',
      resourceType: PAYROLL_RESOURCE,
      resourceId: cycleId,
      after: { rowCount: rows.length },
    });
    return {
      filename: `${cycle.cycleCode}-mobile.csv`,
      contentType: 'text/csv',
      csv,
      rows,
    };
  }

  private async snapshotPayrollInputs(
    employee: {
      id: string;
      guardProfileId: string | null;
    },
    basicSalary: number,
    periodStart: Date,
    periodEnd: Date,
    rules: PayrollRules,
  ) {
    const attendance = await this.snapshotAttendanceInputs(
      employee,
      periodStart,
      periodEnd,
    );

    let alertnessConfirmed = 0;
    let alertnessLate = 0;
    let alertnessMissed = 0;

    if (employee.guardProfileId) {
      const checks = await this.prisma.alertnessCheck.findMany({
        where: {
          guardId: employee.guardProfileId,
          scheduledAt: { gte: periodStart, lte: periodEnd },
          status: { in: ['CONFIRMED', 'LATE', 'MISSED'] },
        },
      });
      for (const c of checks) {
        if (c.status === 'CONFIRMED') alertnessConfirmed += 1;
        else if (c.status === 'LATE') alertnessLate += 1;
        else if (c.status === 'MISSED') alertnessMissed += 1;
      }
    }

    const confirmBonus = rules.alertnessConfirmBonus ?? 500;
    const missPenalty = rules.alertnessMissPenalty ?? 2000;
    const latePenalty = rules.alertnessLatePenalty ?? 500;
    const alertnessBonus = alertnessConfirmed * confirmBonus;
    const alertnessPenalty =
      alertnessMissed * missPenalty + alertnessLate * latePenalty;

    const unpaidLeaveDays = await this.countUnpaidLeaveDays(
      employee.id,
      periodStart,
      periodEnd,
    );
    const unpaidLeaveDeductionAmount = unpaidLeaveDeduction(
      basicSalary,
      unpaidLeaveDays,
      rules,
    );

    let siteAllowance = 0;
    let siteName: string | null = null;
    if (employee.guardProfileId) {
      const deployment = await this.prisma.guardDeployment.findFirst({
        where: {
          guardId: employee.guardProfileId,
          status: 'ACTIVE',
          startDate: { lte: periodEnd },
          OR: [{ endDate: null }, { endDate: { gte: periodStart } }],
        },
      });
      if (deployment) {
        const site = await this.prisma.site.findFirst({
          where: { id: deployment.siteId },
          select: { code: true, name: true },
        });
        if (site) {
          siteName = site.name ?? site.code;
        }
        siteAllowance = rules.defaultSiteAllowance ?? 0;
      }
    }

    return {
      ...attendance,
      alertnessConfirmed,
      alertnessLate,
      alertnessMissed,
      alertnessBonus,
      alertnessPenalty,
      unpaidLeaveDays,
      unpaidLeaveDeduction: unpaidLeaveDeductionAmount,
      siteAllowance,
      siteName,
    };
  }

  private async countUnpaidLeaveDays(
    employeeId: string,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<number> {
    const requests = await this.prisma.leaveRequest.findMany({
      where: {
        employeeId,
        status: 'APPROVED',
        startDate: { lte: periodEnd },
        endDate: { gte: periodStart },
      },
      include: { leaveType: true },
    });
    let days = 0;
    for (const req of requests) {
      if (req.leaveType.isPaidLeave) continue;
      const overlapStart =
        req.startDate > periodStart ? req.startDate : periodStart;
      const overlapEnd = req.endDate < periodEnd ? req.endDate : periodEnd;
      if (overlapEnd >= overlapStart) {
        // Count working days only — a Mon–Sun leave request must not charge
        // the weekend against the employee's pay.
        days += countWorkingDays(overlapStart, overlapEnd);
      }
    }
    return days;
  }

  private async snapshotAttendanceInputs(
    employee: { id: string; guardProfileId: string | null },
    periodStart: Date,
    periodEnd: Date,
  ) {
    if (!employee.guardProfileId) {
      return { totalHours: 0, attendances: [] as unknown[] };
    }

    const attendances = await this.prisma.guardAttendance.findMany({
      where: {
        guardId: employee.guardProfileId,
        clockInAt: { gte: periodStart, lte: periodEnd },
        clockOutAt: { not: null },
        supervisorApproved: true,
      },
    });

    const rows = attendances.map((a) => {
      const hours = attendanceHours(a.clockInAt, a.clockOutAt);
      return {
        attendanceId: a.id,
        siteId: a.siteId,
        clockInAt: a.clockInAt.toISOString(),
        clockOutAt: a.clockOutAt!.toISOString(),
        hours,
        supervisorApproved: a.supervisorApproved,
      };
    });

    const totalHours = rows.reduce((s, r) => s + r.hours, 0);

    return { totalHours, attendances: rows, snapshottedAt: new Date().toISOString() };
  }

  private async generateCustomerPayslips(
    cycle: {
      id: string;
      organizationId: string;
      customerId: string | null;
      periodStart: Date;
      periodEnd: Date;
    },
    user: AuthUser,
    rules: PayrollRules,
    ruleVersionId: string,
  ): Promise<PayslipSnapshotResponseDto[]> {
    if (!cycle.customerId) {
      throw new BadRequestException('CUSTOMER_REQUIRED_FOR_CUSTOMER_PAYROLL');
    }

    const customerEmployees = await this.prisma.customerEmployee.findMany({
      where: {
        organizationId: user.organizationId,
        customerId: cycle.customerId,
        isActive: true,
      },
    });

    const snapshots: PayslipSnapshotResponseDto[] = [];

    for (const ce of customerEmployees) {
      const salaryAssignment =
        await this.customerSalary.getActiveForCustomerEmployee(
          ce.id,
          user.organizationId,
          cycle.periodEnd,
        );
      if (!salaryAssignment) continue;

      const inputsSnapshot = await this.snapshotCustomerAccessInputs(
        ce.id,
        cycle.customerId,
        cycle.periodStart,
        cycle.periodEnd,
      );

      const absentDeduction =
        inputsSnapshot.absentDays > 0
          ? unpaidLeaveDeduction(
              Number(salaryAssignment.basicSalary),
              inputsSnapshot.absentDays,
              rules,
            )
          : 0;
      inputsSnapshot.absentDeduction = absentDeduction;

      const allowanceItems: PayslipLineItem[] = [];
      const allowancesRaw = salaryAssignment.allowances as Record<
        string,
        number
      > | null;
      if (allowancesRaw) {
        for (const [code, amount] of Object.entries(allowancesRaw)) {
          allowanceItems.push({
            code,
            label: ALLOWANCE_LABELS[code] ?? code.replace(/_/g, ' '),
            amount,
            type: 'EARNING',
          });
        }
      }

      const otherDeductions: PayslipLineItem[] = [];
      const deductionsRaw = salaryAssignment.deductions as Record<
        string,
        number
      > | null;
      if (deductionsRaw) {
        for (const [code, amount] of Object.entries(deductionsRaw)) {
          otherDeductions.push({
            code,
            label: code.replace(/_/g, ' '),
            amount,
            type: 'DEDUCTION',
          });
        }
      }

      if (inputsSnapshot.absentDeduction > 0) {
        otherDeductions.push({
          code: 'ABSENCE',
          label: `Absence deduction (${inputsSnapshot.absentDays} days)`,
          amount: inputsSnapshot.absentDeduction,
          type: 'DEDUCTION',
        });
      }

      const calc = calculatePayslip({
        basicSalary: Number(salaryAssignment.basicSalary),
        hoursWorked: inputsSnapshot.totalHours,
        hourlyRate: salaryAssignment.hourlyRate
          ? Number(salaryAssignment.hourlyRate)
          : undefined,
        allowances: allowanceItems,
        loanDeductions: [],
        otherDeductions,
        rules,
      });

      const allDeductions = calc.lines.filter((l) => l.type === 'DEDUCTION');

      const snapshot = await this.prisma.payslipSnapshot.create({
        data: {
          organizationId: user.organizationId,
          cycleId: cycle.id,
          customerEmployeeId: ce.id,
          employeeNumber: ce.employeeNumber ?? ce.id.slice(0, 8),
          employeeName: ce.fullName,
          inputsSnapshot: {
            ...inputsSnapshot,
            tenantType: PayrollTenantType.CUSTOMER_MANAGED_PAYROLL,
            customerId: cycle.customerId,
          } as unknown as Prisma.InputJsonValue,
          allowancesSnapshot: allowanceItems as unknown as Prisma.InputJsonValue,
          deductionsSnapshot: allDeductions as unknown as Prisma.InputJsonValue,
          calculationResult: calc as unknown as Prisma.InputJsonValue,
          grossPay: new Prisma.Decimal(calc.grossPay),
          totalDeductions: new Prisma.Decimal(calc.totalDeductions),
          netPay: new Prisma.Decimal(calc.netPay),
          ruleVersionId,
          createdBy: user.id,
        },
      });

      snapshots.push(this.toPayslipDto(snapshot));
    }

    await this.prisma.payrollCycle.update({
      where: { id: cycle.id },
      data: {
        status: PayrollCycleStatus.CALCULATED,
        reviewedBy: user.id,
      },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'customer_payroll.generated',
      resourceType: PAYROLL_RESOURCE,
      resourceId: cycle.id,
      after: { payslipCount: snapshots.length, customerId: cycle.customerId },
    });

    return snapshots;
  }

  private async snapshotCustomerAccessInputs(
    customerEmployeeId: string,
    customerId: string,
    periodStart: Date,
    periodEnd: Date,
  ) {
    // Absence must only be measured over working days that have actually
    // elapsed. A cycle generated mid-month (or for a future period) used to
    // count every remaining calendar day as absent, which produced huge fake
    // deductions and a net pay that did not match the real attendance.
    const asOf = new Date();
    const elapsedEnd = new Date(
      Math.min(periodEnd.getTime(), asOf.getTime()),
    );

    const entries = await this.prisma.accessEntry.findMany({
      where: {
        customerId,
        employeeId: customerEmployeeId,
        recordedAt: { gte: periodStart, lte: elapsedEnd },
      },
      orderBy: { recordedAt: 'asc' },
    });

    const checkInDays = new Set<string>();
    for (const e of entries) {
      if (e.entryType === 'CHECK_IN') {
        const day = e.recordedAt.toISOString().slice(0, 10);
        // Weekend check-ins are extra presence; they do not offset a missing
        // weekday, so they are excluded from the absence calculation.
        if (isWorkingDayKey(day)) checkInDays.add(day);
      }
    }
    const daysPresent = checkInDays.size;
    const workingDaysElapsed = countWorkingDays(periodStart, elapsedEnd);
    const absentDays = Math.max(0, workingDaysElapsed - daysPresent);
    const totalHours = daysPresent * 8;

    return {
      daysPresent,
      absentDays,
      workingDaysElapsed,
      absenceBasis: 'MON_FRI_ELAPSED',
      asOf: asOf.toISOString(),
      totalHours,
      absentDeduction: 0,
      entryCount: entries.length,
      entries: entries.map((e) => ({
        id: e.id,
        entryType: e.entryType,
        siteId: e.siteId,
        recordedAt: e.recordedAt.toISOString(),
      })),
      snapshottedAt: new Date().toISOString(),
      source: 'access.AccessEntry',
    };
  }

  private requirePortalCustomerId(user: AuthUser): string {
    if (!user.customerId) {
      throw new ForbiddenException('Customer portal scope required');
    }
    return user.customerId;
  }

  private async getCustomerCycleOrThrow(
    cycleId: string,
    organizationId: string,
    customerId: string,
  ) {
    const cycle = await this.prisma.payrollCycle.findFirst({
      where: {
        id: cycleId,
        organizationId,
        customerId,
        tenantType: PayrollTenantType.CUSTOMER_MANAGED_PAYROLL,
      },
    });
    if (!cycle) throw new NotFoundException('Payroll cycle not found');
    return cycle;
  }

  private assertNotCreator(createdBy: string, user: AuthUser) {
    if (createdBy === user.id) {
      throw new ForbiddenException({
        code: 'CREATOR_CANNOT_APPROVE',
        message: 'The officer who created this payroll cycle cannot approve it',
      });
    }
  }

  private toCsv(headers: string[], rows: string[][]): string {
    const escape = (v: string) =>
      v.includes(',') || v.includes('"') ? `"${v.replace(/"/g, '""')}"` : v;
    return [
      headers.join(','),
      ...rows.map((r) => r.map(escape).join(',')),
    ].join('\n');
  }

  private async getCycleOrThrow(id: string, organizationId: string) {
    const cycle = await this.prisma.payrollCycle.findFirst({
      where: { id, organizationId },
    });
    if (!cycle) throw new NotFoundException('Payroll cycle not found');
    return cycle;
  }

  async getPortalReport(
    user: AuthUser,
    from?: string,
    to?: string,
  ): Promise<PayrollPortalReportDto> {
    const period = this.resolveReportPeriod(from, to);
    const organizationId = user.organizationId;
    const money = (count: number, amount: number) => ({ count, amount });

    const cycles = await this.prisma.payrollCycle.findMany({
      where: {
        organizationId,
        periodEnd: { gte: period.from, lte: period.to },
      },
      select: { id: true, tenantType: true, status: true },
    });
    const cycleById = new Map(cycles.map((c) => [c.id, c]));
    const cycleIds = cycles.map((c) => c.id);
    const slips =
      cycleIds.length === 0
        ? []
        : await this.prisma.payslipSnapshot.findMany({
            where: { organizationId, cycleId: { in: cycleIds } },
            select: {
              cycleId: true,
              grossPay: true,
              netPay: true,
              inputsSnapshot: true,
              allowancesSnapshot: true,
              calculationResult: true,
            },
          });

    const emptyPack = (): PayrollTenantPackDto => ({
      cycles: 0,
      payslipSnapshots: 0,
      grossPay: 0,
      netPay: 0,
      overtime: money(0, 0),
      allowances: money(0, 0),
      loanDeductions: money(0, 0),
      statutoryNssf: 0,
      statutoryPaye: 0,
      alertnessBonus: 0,
      alertnessPenalty: 0,
      alertnessMissed: 0,
    });
    const company = emptyPack();
    const customer = emptyPack();
    company.cycles = cycles.filter(
      (c) => c.tenantType === PayrollTenantType.INTERNAL_COMPANY,
    ).length;
    customer.cycles = cycles.filter(
      (c) => c.tenantType === PayrollTenantType.CUSTOMER_MANAGED_PAYROLL,
    ).length;

    let approvedNetPay = 0;
    let unapprovedSnapshots = 0;

    for (const p of slips) {
      const cycle = cycleById.get(p.cycleId);
      const pack =
        cycle?.tenantType === PayrollTenantType.CUSTOMER_MANAGED_PAYROLL
          ? customer
          : company;
      pack.payslipSnapshots += 1;
      pack.grossPay += Number(p.grossPay);
      pack.netPay += Number(p.netPay);
      const approved =
        cycle?.status === PayrollCycleStatus.APPROVED ||
        cycle?.status === PayrollCycleStatus.PAID;
      if (approved) approvedNetPay += Number(p.netPay);
      else unapprovedSnapshots += 1;

      const lines =
        (p.calculationResult as { lines?: PayslipLineItem[] } | null)?.lines ??
        [];
      for (const line of lines) {
        if (line.code === 'OT' && line.type === 'EARNING') {
          pack.overtime.count += 1;
          pack.overtime.amount += line.amount;
        }
        if (line.code === 'NSSF') pack.statutoryNssf += line.amount;
        if (line.code === 'PAYE') pack.statutoryPaye += line.amount;
        if (line.type === 'DEDUCTION' && line.code.startsWith('LOAN-')) {
          pack.loanDeductions.count += 1;
          pack.loanDeductions.amount += line.amount;
        }
      }
      const allowances = Array.isArray(p.allowancesSnapshot)
        ? (p.allowancesSnapshot as unknown as PayslipLineItem[])
        : [];
      for (const a of allowances) {
        pack.allowances.count += 1;
        pack.allowances.amount += Number(a.amount ?? 0);
      }
      const inputs = (p.inputsSnapshot ?? {}) as {
        alertnessBonus?: number;
        alertnessPenalty?: number;
        alertnessMissed?: number;
      };
      pack.alertnessBonus += Number(inputs.alertnessBonus ?? 0);
      pack.alertnessPenalty += Number(inputs.alertnessPenalty ?? 0);
      pack.alertnessMissed += Number(inputs.alertnessMissed ?? 0);
    }

    const dueAlertsOpen = await this.prisma.payrollDueAlert.count({
      where: {
        organizationId,
        status: PayrollDueAlertStatus.DUE,
      },
    });

    const report: PayrollPortalReportDto = {
      from: period.from.toISOString(),
      to: period.to.toISOString(),
      company,
      customer,
      approvedNetPay,
      unapprovedSnapshots,
      dueAlertsOpen,
      notes: [
        'All money figures are from immutable PayslipSnapshot — never recomputed from live attendance.',
        'Company vs customer packs are separate (guards vs customer-employee access days).',
        'approvedNetPay is APPROVED/PAID only; unapprovedSnapshots still appear in tenant packs.',
        'dueAlertsOpen is live (status DUE), not limited to the period window.',
        'E-payroll due alerts fire on the 1st after the period only if the related payroll-service invoice is fully PAID.',
        'Statutory NSSF/PAYE are simplified flat rates — full TRA/SDL/WCF deferred.',
        'Customer payroll officers use customer-web /payroll (own data). No extra customer-payroll IAM role.',
        'Happy path: payroll1 creates the cycle; hr1 is first approver (creator ≠ approver).',
      ],
    };

    await this.audit.record({
      organizationId,
      actorId: user.id,
      action: 'payroll.reports.generated',
      resourceType: PAYROLL_RESOURCE,
      resourceId: organizationId,
      after: {
        from: report.from,
        to: report.to,
        companySlips: company.payslipSnapshots,
        customerSlips: customer.payslipSnapshots,
      },
    });

    return report;
  }

  private resolveReportPeriod(from?: string, to?: string): { from: Date; to: Date } {
    const end = to ? new Date(to) : new Date();
    const start = from
      ? new Date(from)
      : new Date(end.getTime() - 90 * 24 * 60 * 60 * 1000);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new BadRequestException({
        error: 'INVALID_PERIOD',
        message: 'from/to must be valid dates',
      });
    }
    if (to && /^\d{4}-\d{2}-\d{2}$/.test(to.trim())) {
      end.setUTCHours(23, 59, 59, 999);
    }
    if (start > end) {
      throw new BadRequestException({
        error: 'INVALID_PERIOD',
        message: 'from must be before to',
      });
    }
    return { from: start, to: end };
  }

  private toCycleDto(c: {
    id: string;
    organizationId: string;
    tenantType: PayrollTenantType;
    customerId: string | null;
    cycleCode: string;
    periodStart: Date;
    periodEnd: Date;
    status: PayrollCycleStatus;
    ruleVersionId: string;
    approvalInstanceId: string | null;
    createdBy: string;
    reviewedBy: string | null;
    approvedBy: string | null;
    paidAt: Date | null;
    paymentReference: string | null;
    billingInvoiceId?: string | null;
    createdAt: Date;
  }): PayrollCycleResponseDto {
    return {
      id: c.id,
      organizationId: c.organizationId,
      tenantType: c.tenantType,
      customerId: c.customerId,
      cycleCode: c.cycleCode,
      periodStart: c.periodStart,
      periodEnd: c.periodEnd,
      status: c.status,
      ruleVersionId: c.ruleVersionId,
      approvalInstanceId: c.approvalInstanceId,
      createdBy: c.createdBy,
      reviewedBy: c.reviewedBy,
      approvedBy: c.approvedBy,
      paidAt: c.paidAt,
      paymentReference: c.paymentReference,
      billingInvoiceId: c.billingInvoiceId ?? null,
      createdAt: c.createdAt,
    };
  }

  /**
   * Payroll self-service companion data. All of it is self-scoped and
   * deliberately reachable without `ess.access`, so the Payroll portal works
   * for every employee without an administrator unlocking a permission.
   */
  getMyProfile(user: AuthUser) {
    return this.ess.getMe(user);
  }

  listMyLeaveTypes(user: AuthUser) {
    return this.ess.listLeaveTypes(user);
  }

  listMyLeaveBalances(user: AuthUser) {
    return this.ess.listLeaveBalances(user);
  }

  listMyLeaveRequests(user: AuthUser) {
    return this.ess.listMyLeave(user);
  }

  applyMyLeave(dto: EssApplyLeaveDto, user: AuthUser) {
    return this.ess.applyLeave(dto, user);
  }

  getMyLoanBalance(user: AuthUser) {
    return this.ess.getLoanBalance(user);
  }

  /**
   * Self-service payslips — company payroll only, resolved for the signed-in
   * user (explicit link → guard profile → email). Never returns another
   * employee's snapshot and never needs `payroll.manage`.
   */
  async listMyPayslips(user: AuthUser): Promise<MyPayslipResponseDto[]> {
    const employee = await this.selfEmployee.resolve(user, 'PAYROLL');
    const rows = await this.prisma.payslipSnapshot.findMany({
      where: {
        organizationId: user.organizationId,
        employeeId: employee.id,
        supersededById: null,
      },
      include: { cycle: true },
      orderBy: { createdAt: 'desc' },
      take: 36,
    });
    return rows.map((row) => this.toMyPayslipDto(row));
  }

  async getMyPayslip(id: string, user: AuthUser): Promise<MyPayslipResponseDto> {
    const employee = await this.selfEmployee.resolve(user, 'PAYROLL');
    const row = await this.prisma.payslipSnapshot.findFirst({
      where: {
        id,
        organizationId: user.organizationId,
        employeeId: employee.id,
      },
      include: { cycle: true },
    });
    if (!row) throw new NotFoundException('Payslip not found');
    return this.toMyPayslipDto(row);
  }

  private toMyPayslipDto(p: {
    id: string;
    organizationId: string;
    cycleId: string;
    employeeId: string | null;
    customerEmployeeId?: string | null;
    employeeNumber: string;
    employeeName: string;
    inputsSnapshot: unknown;
    allowancesSnapshot: unknown;
    deductionsSnapshot: unknown;
    calculationResult: unknown;
    grossPay: Prisma.Decimal;
    totalDeductions: Prisma.Decimal;
    netPay: Prisma.Decimal;
    ruleVersionId: string;
    createdAt: Date;
    cycle: {
      cycleCode: string;
      status: PayrollCycleStatus;
      tenantType: PayrollTenantType;
      periodStart: Date;
      periodEnd: Date;
    };
  }): MyPayslipResponseDto {
    return {
      ...this.toPayslipDto(p),
      cycleCode: p.cycle.cycleCode,
      cycleStatus: p.cycle.status,
      tenantType: p.cycle.tenantType,
      periodStart: p.cycle.periodStart,
      periodEnd: p.cycle.periodEnd,
    };
  }

  private toPayslipDto(p: {
    id: string;
    organizationId: string;
    cycleId: string;
    employeeId: string | null;
    customerEmployeeId?: string | null;
    employeeNumber: string;
    employeeName: string;
    inputsSnapshot: unknown;
    allowancesSnapshot: unknown;
    deductionsSnapshot: unknown;
    calculationResult: unknown;
    grossPay: Prisma.Decimal;
    totalDeductions: Prisma.Decimal;
    netPay: Prisma.Decimal;
    ruleVersionId: string;
    createdAt: Date;
  }): PayslipSnapshotResponseDto {
    return {
      id: p.id,
      organizationId: p.organizationId,
      cycleId: p.cycleId,
      employeeId: p.employeeId,
      customerEmployeeId: p.customerEmployeeId ?? null,
      employeeNumber: p.employeeNumber,
      employeeName: p.employeeName,
      inputsSnapshot: p.inputsSnapshot,
      allowancesSnapshot: p.allowancesSnapshot,
      deductionsSnapshot: p.deductionsSnapshot,
      calculationResult: p.calculationResult,
      grossPay: Number(p.grossPay),
      totalDeductions: Number(p.totalDeductions),
      netPay: Number(p.netPay),
      ruleVersionId: p.ruleVersionId,
      createdAt: p.createdAt,
    };
  }
}
