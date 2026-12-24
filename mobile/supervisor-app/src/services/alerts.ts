import { apiRequest } from '@/services/api';

export type FieldAlert = {
  id: string;
  siteId: string;
  guardId?: string | null;
  alertType: string;
  severity: string;
  message: string;
  acknowledged: boolean;
  acknowledgedBy?: string | null;
  escalationStage?: string;
  createdAt: string;
};

/**
 * List field alerts. Omit siteId for every site on the supervisor's allowlist
 * (the server scopes the response); pass one to focus a single site.
 */
export async function listFieldAlerts(
  siteId?: string,
  acknowledged?: boolean,
): Promise<FieldAlert[]> {
  const q = new URLSearchParams();
  if (siteId) q.set('siteId', siteId);
  if (acknowledged !== undefined) {
    q.set('acknowledged', String(acknowledged));
  }
  const rows = await apiRequest<FieldAlert[]>(
    `/attendance/field-alerts?${q}`,
  );
  return Array.isArray(rows) ? rows : [];
}

export async function acknowledgeAlert(id: string): Promise<FieldAlert> {
  return apiRequest<FieldAlert>(
    `/attendance/field-alerts/${id}/acknowledge`,
    { method: 'POST' },
  );
}

export async function escalateAlert(id: string): Promise<FieldAlert> {
  return apiRequest<FieldAlert>(
    `/attendance/field-alerts/${id}/escalate`,
    { method: 'POST' },
  );
}
