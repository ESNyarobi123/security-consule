import { apiRequest } from '@/services/api';

export type IncidentStatus =
  | 'OPEN'
  | 'INVESTIGATING'
  | 'RESOLVED'
  | 'CLOSED';

export type Incident = {
  id: string;
  siteId: string;
  incidentNumber?: string;
  category?: string;
  severity?: string;
  status: IncidentStatus | string;
  title: string;
  description?: string;
  createdAt?: string;
  allowedNextStatuses?: IncidentStatus[];
  blockedReason?: string | null;
};

/**
 * List incidents. Omit siteId for every site on the supervisor's allowlist
 * (the server scopes the response); pass one to focus a single site.
 */
export async function listIncidents(siteId?: string): Promise<Incident[]> {
  const q = new URLSearchParams();
  if (siteId) q.set('siteId', siteId);
  const rows = await apiRequest<Incident[]>(`/incidents?${q}`);
  return Array.isArray(rows) ? rows : [];
}

export type IncidentStatusUpdate =
  | { status: 'OPEN' | 'INVESTIGATING' }
  | { status: 'RESOLVED'; resolution: string; actionTaken?: string }
  | {
      status: 'CLOSED';
      resolution: string;
      closureApprovalNote: string;
      actionTaken?: string;
    };

export async function updateStatus(
  id: string,
  update: IncidentStatusUpdate,
): Promise<Incident> {
  return apiRequest<Incident>(`/incidents/${id}/status`, {
    method: 'PATCH',
    body: update,
  });
}
