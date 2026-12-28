import { apiRequest } from '@/services/api';

export type AttendanceRecord = {
  id: string;
  guardId: string;
  siteId: string;
  clockInAt: string;
  clockOutAt?: string | null;
  syncStatus?: string;
  supervisorApproved: boolean;
  remarks?: string | null;
};

/**
 * List attendance. Omit siteId for every site on the supervisor's allowlist
 * (the server scopes the response); pass one to focus a single site.
 */
export async function listAttendance(
  siteId?: string,
  supervisorApproved?: boolean,
): Promise<AttendanceRecord[]> {
  const q = new URLSearchParams();
  if (siteId) q.set('siteId', siteId);
  if (supervisorApproved !== undefined) {
    q.set('supervisorApproved', String(supervisorApproved));
  }
  const rows = await apiRequest<AttendanceRecord[]>(`/attendance?${q}`);
  return Array.isArray(rows) ? rows : [];
}

/** LINDO — one row per guard currently on duty, with geofence status. */
export type LiveLocation = {
  attendanceId: string;
  guardId: string;
  employeeNumber?: string | null;
  guardName?: string | null;
  siteId: string;
  siteCode?: string | null;
  siteName?: string | null;
  clockInAt: string;
  lastSeenAt?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  distanceM?: number | null;
  geofence?: 'INSIDE' | 'OUTSIDE' | 'UNKNOWN' | null;
  gpsSource?: string | null;
  stale: boolean;
};

export async function listLiveLocations(siteId?: string): Promise<LiveLocation[]> {
  const q = siteId ? `?${new URLSearchParams({ siteId })}` : '';
  const rows = await apiRequest<LiveLocation[]>(`/attendance/live-locations${q}`);
  return Array.isArray(rows) ? rows : [];
}

export async function approveAttendance(
  id: string,
): Promise<AttendanceRecord> {
  return apiRequest<AttendanceRecord>(`/attendance/${id}/approve`, {
    method: 'POST',
  });
}

export async function supervisorClockIn(body: {
  guardId: string;
  siteId: string;
  shiftId?: string;
  remarks?: string;
}): Promise<AttendanceRecord> {
  return apiRequest<AttendanceRecord>('/attendance/supervisor-clock-in', {
    method: 'POST',
    body,
  });
}

export type SupervisorVisitSite = {
  id: string;
  code: string;
  name: string;
  latitude?: number | null;
  longitude?: number | null;
  geofenceRadiusM: number;
  openAttendanceId?: string | null;
  clockInAt?: string | null;
  todayVisits: number;
  /** True when the site is granted directly to this supervisor (not via branch). */
  dedicated?: boolean;
};

export type SupervisorBranchScope = {
  id: string;
  name: string;
  /** Active site ids in the branch (branch-level "overall" supervision). */
  siteIds: string[];
};

export type SupervisorScope = {
  sites: SupervisorVisitSite[];
  branchScope: SupervisorBranchScope[];
};

export type SupervisorVisitRecord = {
  id: string;
  siteId: string;
  clockInAt: string;
  clockOutAt?: string | null;
  clockInGeofence?: string | null;
  clockOutGeofence?: string | null;
  duplicate?: boolean;
};

export async function getSupervisorScope(): Promise<SupervisorScope> {
  const res = await apiRequest<{
    sites?: SupervisorVisitSite[];
    branchScope?: SupervisorBranchScope[];
  }>('/attendance/supervisor/me');
  return {
    sites: Array.isArray(res?.sites) ? res.sites : [],
    branchScope: Array.isArray(res?.branchScope) ? res.branchScope : [],
  };
}

export async function listMySupervisorSites(): Promise<SupervisorVisitSite[]> {
  const scope = await getSupervisorScope();
  return scope.sites;
}

export async function supervisorSelfClockIn(body: {
  siteId: string;
  gps?: {
    latitude: number;
    longitude: number;
    accuracyMeters?: number | null;
    source?: string;
  };
  remarks?: string;
}): Promise<SupervisorVisitRecord> {
  return apiRequest<SupervisorVisitRecord>('/attendance/supervisor/clock-in', {
    method: 'POST',
    body,
  });
}

export async function supervisorSelfClockOut(body: {
  siteId: string;
  gps?: {
    latitude: number;
    longitude: number;
    accuracyMeters?: number | null;
    source?: string;
  };
  remarks?: string;
}): Promise<SupervisorVisitRecord> {
  return apiRequest<SupervisorVisitRecord>('/attendance/supervisor/clock-out', {
    method: 'POST',
    body,
  });
}
