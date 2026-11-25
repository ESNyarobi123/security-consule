import { apiRequest } from './api';
import type { IconName } from '@/ui/ui';

export const services = {
  profile: { name: 'Employee profile', icon: 'person-circle-outline' },
  attendance: { name: 'Attendance', icon: 'time-outline' },
  leave: { name: 'Leave', icon: 'calendar-outline' },
  payslips: { name: 'Payslips', icon: 'receipt-outline' },
  loans: { name: 'Loans', icon: 'cash-outline' },
  cash: { name: 'Petty cash', icon: 'wallet-outline' },
  requests: { name: 'My requests', icon: 'documents-outline' },
  approvals: { name: 'Approvals', icon: 'checkmark-done-outline' },
  training: { name: 'Training', icon: 'school-outline' },
  security: { name: 'Account security', icon: 'lock-closed-outline' },
} as const satisfies Record<string, { name: string; icon: IconName }>;

export type Service = keyof typeof services;
export type Entry = {
  id: string;
  title: string;
  detail: string;
  status?: string;
  canAcknowledge?: boolean;
};
export type Records = { entries: Entry[]; note?: string };
export function date(value?: string | null) {
  return value ? new Date(value).toLocaleDateString('en-GB') : '—';
}
export const money = (amount: number) =>
  'TZS ' + Number(amount).toLocaleString('en-GB');
export const friendly = (value: string) =>
  value
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());
const get = <T>(path: string) => apiRequest<T>('/ess/' + path);
export const itemLoans = [
  'SECURITY_BOOTS',
  'SMARTPHONE',
  'UNIFORM',
  'EQUIPMENT',
];

export async function loadRecords(service: Service): Promise<Records> {
  switch (service) {
    case 'profile': {
      const p = await get<{
        id: string;
        fullName: string;
        employeeNumber: string;
        status: string;
        department?: string;
        phone?: string;
        email?: string;
        hireDate?: string;
        guardProfileId?: string;
        employmentType: string;
      }>('me');
      return {
        entries: [
          {
            id: p.id,
            title: p.fullName,
            status: p.status,
            detail: [
              'Employee ' + p.employeeNumber,
              p.department,
              friendly(p.employmentType),
              p.email,
              p.phone,
              p.hireDate && 'Joined ' + date(p.hireDate),
              p.guardProfileId && 'Guard profile linked',
            ]
              .filter(Boolean)
              .join('\n'),
          },
        ],
      };
    }
    case 'attendance': {
      const pack = await get<{
        note: string;
        rows: {
          id: string;
          siteName?: string;
          siteCode?: string;
          clockInAt: string;
          clockOutAt?: string;
          clockInMethod: string;
          supervisorApproved: boolean;
        }[];
      }>('attendance');
      return {
        note: pack.note,
        entries: pack.rows.map((r) => ({
          id: r.id,
          title: r.siteName || r.siteCode || 'Shift',
          status: r.clockOutAt ? 'Completed' : 'Open',
          detail:
            'In  ' +
            new Date(r.clockInAt).toLocaleString() +
            (r.clockOutAt
              ? '\nOut  ' + new Date(r.clockOutAt).toLocaleString()
              : '') +
            '\n' +
            friendly(r.clockInMethod || 'Clock in') +
            ' · ' +
            (r.supervisorApproved ? 'Supervisor approved' : 'Awaiting review'),
        })),
      };
    }
    case 'leave': {
      const [balances, rows] = await Promise.all([
        get<
          {
            name: string;
            remainingDays: number;
            usedDays: number;
            pendingDays: number;
            annualQuotaDays: number;
          }[]
        >('leave/balance'),
        get<
          {
            id: string;
            reason: string;
            startDate: string;
            endDate: string;
            days: number;
            status: string;
          }[]
        >('leave/requests'),
      ]);
      return {
        note: balances
          .map(
            (b) =>
              b.name +
              ' · ' +
              b.remainingDays +
              ' days remaining' +
              '\n' +
              b.usedDays +
              ' used · ' +
              b.pendingDays +
              ' pending · ' +
              b.annualQuotaDays +
              ' annual quota',
          )
          .join('\n'),
        entries: rows.map((r) => ({
          id: r.id,
          title: r.reason,
          status: r.status,
          detail:
            date(r.startDate) +
            ' – ' +
            date(r.endDate) +
            ' · ' +
            r.days +
            ' days',
        })),
      };
    }
    case 'training': {
      const rows = await get<
        {
          id: string;
          title: string;
          provider?: string;
          startDate?: string;
          endDate?: string;
          notes?: string;
          status: string;
        }[]
      >('training');
      return {
        entries: rows.map((r) => ({
          ...r,
          detail: [
            r.provider,
            date(r.startDate) + ' – ' + date(r.endDate),
            r.notes,
          ]
            .filter(Boolean)
            .join('\n'),
        })),
      };
    }
    case 'payslips': {
      const rows = await get<
        {
          id: string;
          createdAt: string;
          netPay: number;
          grossPay: number;
          totalDeductions: number;
        }[]
      >('payslips');
      return {
        entries: rows.map((r) => ({
          id: r.id,
          title: money(r.netPay) + ' net',
          detail:
            date(r.createdAt) +
            '\nGross ' +
            money(r.grossPay) +
            ' · Deductions ' +
            money(r.totalDeductions),
        })),
      };
    }
    case 'loans': {
      const [balance, rows] = await Promise.all([
        get<{ outstandingBalance: number }>('loans/balance'),
        get<
          {
            id: string;
            loanNumber: string;
            loanType: string;
            principalAmount: number;
            monthlyInstallment: number;
            employeeAcknowledgedAt?: string;
            status: string;
          }[]
        >('loans'),
      ]);
      return {
        note: 'Outstanding balance · ' + money(balance.outstandingBalance),
        entries: rows.map((r) => ({
          id: r.id,
          title: r.loanNumber,
          status: r.status,
          detail:
            money(r.principalAmount) +
            ' · ' +
            money(r.monthlyInstallment) +
            ' monthly',
          canAcknowledge:
            r.status === 'ACTIVE' &&
            itemLoans.includes(r.loanType) &&
            !r.employeeAcknowledgedAt,
        })),
      };
    }
    case 'cash': {
      const rows = await get<
        {
          id: string;
          voucherNumber: string;
          purpose: string;
          amount: number;
          status: string;
        }[]
      >('petty-cash');
      return {
        entries: rows.map((r) => ({
          id: r.id,
          title: money(r.amount),
          status: r.status,
          detail: r.voucherNumber + ' · ' + r.purpose,
        })),
      };
    }
    case 'requests': {
      const rows = await get<
        {
          id: string;
          kind: string;
          title: string;
          detail?: string;
          status: string;
          createdAt: string;
        }[]
      >('requests');
      return {
        entries: rows.map((r) => ({
          ...r,
          id: r.kind + '-' + r.id,
          detail: [friendly(r.kind), date(r.createdAt), r.detail]
            .filter(Boolean)
            .join(' · '),
        })),
      };
    }
    case 'approvals': {
      const rows = await get<
        {
          id: string;
          resourceType: string;
          currentStepName?: string;
          mine: boolean;
          status: string;
        }[]
      >('approvals');
      return {
        entries: rows.map((r) => ({
          id: r.id,
          title: friendly(r.resourceType),
          status: r.status,
          detail: [
            r.mine ? 'Your request' : 'Assigned for review',
            r.currentStepName,
          ]
            .filter(Boolean)
            .join(' · '),
        })),
      };
    }
    case 'security':
      return { entries: [] };
  }
}
