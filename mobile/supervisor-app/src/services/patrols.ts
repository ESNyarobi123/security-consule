import { apiRequest } from '@/services/api';

export type PatrolRouteCheckpoint = {
  id: string;
  code: string;
  name: string;
};

export type PatrolRoute = {
  id: string;
  siteId: string;
  siteCode?: string | null;
  siteName?: string | null;
  name: string;
  coverageStatus?: string;
  slaStatus?: string;
  scannedToday?: number;
  checkpointCount?: number;
  checkpoints?: PatrolRouteCheckpoint[];
  dueMinutesFromMidnight?: number;
  dueAt?: string;
};

export type PatrolScan = {
  id: string;
  guardId: string;
  siteId: string;
  siteCode?: string | null;
  siteName?: string | null;
  checkpointCode?: string | null;
  checkpointName?: string | null;
  scannedAt: string;
  method?: string;
};

/**
 * List patrol routes. Omit siteId for every site on the supervisor's
 * allowlist (the server scopes the response); pass one to focus a site.
 */
export async function listPatrolRoutes(siteId?: string): Promise<PatrolRoute[]> {
  const q = new URLSearchParams();
  if (siteId) q.set('siteId', siteId);
  const rows = await apiRequest<PatrolRoute[]>(
    `/operations/patrol-routes?${q}`,
  );
  return Array.isArray(rows) ? rows : [];
}

/**
 * List today's patrol scans. Omit siteId for every site on the supervisor's
 * allowlist (the server scopes the response); pass one to focus a site.
 */
export async function listPatrolScans(siteId?: string): Promise<PatrolScan[]> {
  const q = new URLSearchParams();
  if (siteId) q.set('siteId', siteId);
  const rows = await apiRequest<PatrolScan[]>(`/attendance/patrols?${q}`);
  return Array.isArray(rows) ? rows : [];
}

export async function markRouteMissed(id: string): Promise<unknown> {
  return apiRequest(`/operations/patrol-routes/${id}/mark-missed`, {
    method: 'POST',
  });
}

export type Checkpoint = {
  id: string;
  siteId: string;
  siteCode?: string | null;
  siteName?: string | null;
  code: string;
  name: string;
  zone?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  isActive: boolean;
};

/** Active checkpoints for a site (or the whole allowlist when omitted). */
export async function listCheckpoints(siteId?: string): Promise<Checkpoint[]> {
  const q = new URLSearchParams();
  if (siteId) q.set('siteId', siteId);
  const rows = await apiRequest<Checkpoint[]>(
    `/operations/checkpoints?${q}`,
  );
  return Array.isArray(rows) ? rows : [];
}

export async function createCheckpoint(body: {
  siteId: string;
  code: string;
  name: string;
  latitude?: number;
  longitude?: number;
}): Promise<Checkpoint> {
  return apiRequest<Checkpoint>('/operations/checkpoints', {
    method: 'POST',
    body,
  });
}

export async function createPatrolRoute(body: {
  siteId: string;
  name: string;
  checkpointIds: string[];
  dueMinutesFromMidnight?: number;
}): Promise<PatrolRoute> {
  return apiRequest<PatrolRoute>('/operations/patrol-routes', {
    method: 'POST',
    body,
  });
}
