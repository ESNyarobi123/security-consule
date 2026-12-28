import { apiRequest } from '@/services/api';

export type GuardSummary = {
  id: string;
  userId?: string;
  employeeNumber?: string;
  fullName?: string | null;
  employee?: { employeeId?: string; fullName?: string | null } | null;
  status?: string;
};

/** Optional name map for attendance / alert rows. */
export async function listGuards(): Promise<GuardSummary[]> {
  const rows = await apiRequest<GuardSummary[]>('/guards');
  return Array.isArray(rows) ? rows : [];
}

export function guardNameMap(
  guards: GuardSummary[],
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const g of guards) {
    // The API exposes the name on employee.fullName (and now top-level
    // fullName); never fall back to a truncated UUID as the displayed label.
    const label = g.fullName || g.employee?.fullName || g.employeeNumber || 'Guard';
    if (g.id) map[g.id] = label;
  }
  return map;
}
