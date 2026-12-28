import { apiRequest } from '@/services/api';

export type ShiftAssignment = {
  id: string;
  guardId: string;
  employeeNumber?: string | null;
  status: string;
  supervisorId?: string | null;
  assignedAt: string;
};

export type Shift = {
  id: string;
  siteId: string;
  name: string;
  startAt: string;
  endAt: string;
  status: string;
  assignments?: ShiftAssignment[];
};

export type Deployment = {
  id: string;
  guardId: string;
  siteId: string;
  postId?: string | null;
  postCode?: string | null;
  postName?: string | null;
  status: string;
  contractNumber?: string | null;
  startDate: string;
  endDate?: string | null;
};

export const listOffGuards = (siteId: string) =>
  apiRequest<string[]>(`/operations/shifts/relief/${encodeURIComponent(siteId)}`);

/**
 * List shifts. Omit siteId for every site on the supervisor's allowlist
 * (the server scopes the response); pass one to focus a single site.
 */
export async function listShifts(siteId?: string): Promise<Shift[]> {
  const q = new URLSearchParams();
  if (siteId) q.set('siteId', siteId);
  const rows = await apiRequest<Shift[]>(`/operations/shifts?${q}`);
  return Array.isArray(rows) ? rows : [];
}

export async function confirmAssignment(
  shiftId: string,
  assignmentId: string,
): Promise<Shift> {
  return apiRequest<Shift>(
    `/operations/shifts/${shiftId}/assignments/${assignmentId}/confirm`,
    { method: 'POST' },
  );
}

export async function replaceAssignment(
  shiftId: string,
  assignmentId: string,
  replacementGuardId: string,
  utcOffsetMinutes: number,
): Promise<Shift> {
  return apiRequest<Shift>(
    `/operations/shifts/${shiftId}/assignments/${assignmentId}/replace`,
    { method: 'POST', body: { replacementGuardId, utcOffsetMinutes } },
  );
}

export async function listDeployments(): Promise<Deployment[]> {
  const rows = await apiRequest<Deployment[]>('/operations/deployments');
  return Array.isArray(rows) ? rows : [];
}
