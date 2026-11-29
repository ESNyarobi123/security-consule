/**
 * Marekebisho 2026-11-29 — roster policy.
 *
 * Shifts are a single continuous window; the UI offers these five presets and
 * the server rejects anything longer than 48h.
 */
export const SHIFT_DURATION_PRESETS_H = [8, 12, 24, 36, 48] as const;
export const MIN_SHIFT_HOURS = 1;
export const MAX_SHIFT_HOURS = 48;

/** At most this many off days per guard per calendar month. */
export const MAX_OFF_DAYS_PER_MONTH = 4;

/** Alertness cadence choices live in shared so every layer uses one list. */
export { ALERTNESS_FREQUENCY_CHOICES } from '@pssms/shared';

/**
 * Roles that are never rostered onto a shift. Everyone else — supervisors,
 * field officers, operations/regional/technical managers, guards, gate
 * officers and the remaining office roles — can be assigned.
 *
 * The codes are the seeded IAM role codes (backend/prisma/seeds/seed.ts).
 */
export const ROLES_EXCLUDED_FROM_SHIFTS = new Set<string>([
  'SUPER_ADMIN',
  'CMD',
  'CEO',
  'GENERAL_MANAGER',
  'BRANCH_MANAGER',
  'DEPARTMENT_HEAD',
  'HR_OFFICER',
  'PROCUREMENT_OFFICER',
  'LEGAL',
  'DPO',
]);

export function isRoleExcludedFromShifts(roleCode: string): boolean {
  return ROLES_EXCLUDED_FROM_SHIFTS.has(roleCode);
}

/** Rounded duration in hours for display/reporting. */
export function shiftDurationHours(startAt: Date, endAt: Date): number {
  return Math.round(((endAt.getTime() - startAt.getTime()) / 3_600_000) * 100) / 100;
}
