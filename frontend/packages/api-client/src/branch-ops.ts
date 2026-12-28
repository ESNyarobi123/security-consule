/**
 * Branch Operations (portal 35.23) — sites, access points (gates), deployments,
 * shifts, attendance board, field alerts, electronic occurrence book (EOB),
 * patrol checkpoints/scans, incidents (create/list/status).
 * Permission: `operations.manage` (sites/gates also accept `enterprise.manage`;
 * attendance/field-alerts/patrol list also accept `attendance.manage`;
 * incidents require `incidents.manage`).
 * Keep `/operations` as guard readiness; this module is BOM/Field site ops.
 */
import { authHeaders, clearSession, getRefreshToken, setTokens } from '@pssms/auth';
import { listBranches, listGuards, type Branch, type Guard } from './admin';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  meta?: Record<string, unknown>;
};

const coreUrl = () =>
  process.env.NEXT_PUBLIC_CORE_API_URL ?? 'http://localhost:4001';

async function parseEnvelope<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(await res.text());
  const json = (await res.json()) as ApiEnvelope<T>;
  return json.data;
}

let refreshInFlight: Promise<string | null> | null = null;

async function tryRefresh(): Promise<string | null> {
  const rt = getRefreshToken();
  if (!rt) return null;
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch(`${coreUrl()}/api/v1/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: rt }),
        });
        if (!res.ok) return null;
        const json = (await res.json()) as ApiEnvelope<{
          accessToken: string;
          refreshToken: string;
        }>;
        setTokens(json.data.accessToken, json.data.refreshToken);
        return json.data.accessToken;
      } catch {
        return null;
      } finally {
        setTimeout(() => {
          refreshInFlight = null;
        }, 0);
      }
    })();
  }
  return refreshInFlight;
}

async function coreFetch<T>(
  path: string,
  init: RequestInit & { token?: string } = {},
): Promise<T> {
  const { token, ...rest } = init;
  const doFetch = (access?: string | null) =>
    fetch(`${coreUrl()}${path}`, {
      ...rest,
      headers: {
        ...(rest.body != null
          ? { 'Content-Type': 'application/json' }
          : {}),
        ...authHeaders(access ?? token),
        ...(rest.headers ?? {}),
      },
    });

  let res = await doFetch(token);
  if (res.status === 401) {
    const next = await tryRefresh();
    if (next) res = await doFetch(next);
    else {
      clearSession();
      throw new Error('Session expired');
    }
  }
  return parseEnvelope<T>(res);
}

export type { Branch, Guard };
export { listBranches, listGuards };

export type Site = {
  id: string;
  organizationId: string;
  branchId: string;
  customerId?: string | null;
  code: string;
  name: string;
  address?: string | null;
  /** LINDO — the site pin and the radius of its protected area. */
  latitude?: number | null;
  longitude?: number | null;
  geofenceRadiusM?: number;
  isActive: boolean;
};

export type Deployment = {
  id: string;
  guardId: string;
  siteId: string;
  /** Guard duty post inside the site (enterprise.site_posts.id). */
  postId?: string | null;
  postCode?: string | null;
  postName?: string | null;
  /** Required on create (G2); null on legacy seed rows until backfilled. */
  contractId?: string | null;
  contractNumber?: string | null;
  customerId?: string | null;
  status: string;
  startDate: string;
  endDate?: string | null;
};

export type Shift = {
  id: string;
  siteId: string;
  name: string;
  startAt: string;
  endAt: string;
  status: string;
  /** Marekebisho 2026-11-29 — roster + alertness cadence. */
  durationHours?: number | null;
  alertnessFrequencyMinutes?: number | null;
  instructions?: string | null;
  assignments?: ShiftAssignmentRow[];
};

export type ShiftAssignmentRow = {
  id: string;
  guardId?: string | null;
  employeeId?: string | null;
  employeeNumber?: string | null;
  fullName?: string | null;
  status: string;
  supervisorId?: string | null;
  assignedAt: string;
};

/** The five cadences the scheduler may pick, in minutes. */
export const ALERTNESS_FREQUENCY_CHOICES = [30, 60, 120, 180, 240] as const;
/** The five roster duration presets, in hours. */
export const SHIFT_DURATION_PRESETS_H = [8, 12, 24, 36, 48] as const;

export type FieldAlert = {
  id: string;
  organizationId: string;
  siteId: string;
  guardId?: string | null;
  alertType: string;
  severity: string;
  message: string;
  acknowledged: boolean;
  acknowledgedBy?: string | null;
  escalationStage: string;
  escalatedAt?: string | null;
  escalatedBy?: string | null;
  createdAt: string;
};

export type AttendanceRecord = {
  id: string;
  guardId: string;
  siteId: string;
  shiftId?: string | null;
  clockInAt: string;
  clockOutAt?: string | null;
  clockInMethod: string;
  clockOutMethod?: string | null;
  geofenceWarning: boolean;
  /** LINDO — structured clock-in geofence outcome. */
  geofence?: 'INSIDE' | 'OUTSIDE' | 'UNKNOWN' | null;
  distanceM?: number | null;
  gpsSource?: string | null;
  isLate: boolean;
  lateMinutes: number;
  isOvertime: boolean;
  overtimeMinutes: number;
  supervisorApproved: boolean;
  remarks?: string | null;
  syncStatus: string;
};

export type PendingAlertness = {
  id: string;
  organizationId: string;
  guardId: string;
  siteId: string;
  shiftId?: string | null;
  scheduledAt: string;
  status: string;
  referenceNumber?: string | null;
  /** Module 10-A — due passed; confirm will record LATE until mark-missed */
  pastDue?: boolean;
};

/** Module 10-C — completed alertness audit roster */
export type AlertnessHistoryRow = {
  id: string;
  organizationId: string;
  guardId: string;
  siteId: string;
  shiftId?: string | null;
  scheduledAt: string;
  confirmedAt?: string | null;
  status: string;
  method?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  referenceNumber?: string | null;
  supervisorRemarks?: string | null;
  employeeNumber?: string | null;
  siteCode?: string | null;
  siteName?: string | null;
};

export const listAlertnessHistory = (
  params?: {
    guardId?: string;
    siteId?: string;
    status?: string;
    from?: string;
    to?: string;
    take?: number;
  },
  token?: string,
) => {
  const sp = new URLSearchParams();
  if (params?.guardId) sp.set('guardId', params.guardId);
  if (params?.siteId) sp.set('siteId', params.siteId);
  if (params?.status) sp.set('status', params.status);
  if (params?.from) sp.set('from', params.from);
  if (params?.to) sp.set('to', params.to);
  if (params?.take !== undefined) sp.set('take', String(params.take));
  const q = sp.toString() ? `?${sp}` : '';
  return coreFetch<AlertnessHistoryRow[]>(
    `/api/v1/attendance/alertness/history${q}`,
    { token },
  );
};

export const listSites = (token?: string) =>
  coreFetch<Site[]>('/api/v1/enterprise/sites', { token });

export const createSite = (
  body: {
    branchId: string;
    code: string;
    name: string;
    customerId?: string;
    address?: string;
    /** LINDO — both coordinates together, or neither. */
    latitude?: number;
    longitude?: number;
    geofenceRadiusM?: number;
  },
  token?: string,
) =>
  coreFetch<Site>('/api/v1/enterprise/sites', {
    method: 'POST',
    body: JSON.stringify(body),
    token,
  });

export const updateSite = (
  siteId: string,
  body: {
    code?: string;
    name?: string;
    customerId?: string | null;
    address?: string | null;
    isActive?: boolean;
    latitude?: number | null;
    longitude?: number | null;
    geofenceRadiusM?: number;
  },
  token?: string,
) =>
  coreFetch<Site>(`/api/v1/enterprise/sites/${siteId}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
    token,
  });

export const deleteSite = (siteId: string, token?: string) =>
  coreFetch<{ deleted: boolean }>(`/api/v1/enterprise/sites/${siteId}`, {
    method: 'DELETE',
    token,
  });

/** LINDO — one row per guard on duty, with the last known position. */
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

export const listLiveLocations = (
  params?: { siteId?: string },
  token?: string,
) => {
  const q = params?.siteId
    ? `?${new URLSearchParams({ siteId: params.siteId })}`
    : '';
  return coreFetch<LiveLocation[]>(`/api/v1/attendance/live-locations${q}`, {
    token,
  });
};

/** Module 27-A — site access points (gates) for Branch Ops. */
export type GateType = 'PEDESTRIAN' | 'VEHICLE' | 'MIXED';

export type SiteGate = {
  id: string;
  organizationId: string;
  siteId: string;
  siteCode?: string | null;
  siteName?: string | null;
  code: string;
  name: string;
  gateType: string;
  isActive: boolean;
  createdAt: string;
};

/** Guard duty post inside a geofenced site (distinct from a Gate). */
export type SitePost = {
  id: string;
  organizationId: string;
  siteId: string;
  siteCode?: string | null;
  siteName?: string | null;
  code: string;
  name: string;
  description?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export const listSitePosts = (
  params?: { siteId?: string; active?: boolean },
  token?: string,
) => {
  const sp = new URLSearchParams();
  if (params?.siteId) sp.set('siteId', params.siteId);
  if (typeof params?.active === 'boolean') {
    sp.set('active', String(params.active));
  }
  const q = sp.toString() ? `?${sp}` : '';
  return coreFetch<SitePost[]>(`/api/v1/enterprise/site-posts${q}`, { token });
};

export const createSitePost = (
  body: {
    siteId: string;
    code: string;
    name: string;
    description?: string;
  },
  token?: string,
) =>
  coreFetch<SitePost>('/api/v1/enterprise/site-posts', {
    method: 'POST',
    body: JSON.stringify(body),
    token,
  });

export const updateSitePost = (
  id: string,
  body: {
    code?: string;
    name?: string;
    description?: string | null;
    isActive?: boolean;
  },
  token?: string,
) =>
  coreFetch<SitePost>(`/api/v1/enterprise/site-posts/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
    token,
  });

export const deleteSitePost = (id: string, token?: string) =>
  coreFetch<{ deleted: boolean; id: string }>(
    `/api/v1/enterprise/site-posts/${id}`,
    { method: 'DELETE', token },
  );


/** Marekebisho #6 — staff who may be rostered (excluded roles filtered). */
export type ShiftableStaff = {
  id: string;
  fullName: string;
  employeeNumber: string;
  employmentType: string;
};

export const listShiftableStaff = (token?: string) =>
  coreFetch<ShiftableStaff[]>('/api/v1/operations/shifts/shiftable-staff', {
    token,
  });

/** Marekebisho #5 — dated off days, at most 4 per guard per month. */
export type OffDay = {
  id: string;
  guardId: string;
  employeeNumber?: string | null;
  date: string;
  note?: string | null;
};

export const listOffDays = (
  params: { month: string; guardId?: string },
  token?: string,
) => {
  const sp = new URLSearchParams({ month: params.month });
  if (params.guardId) sp.set('guardId', params.guardId);
  return coreFetch<OffDay[]>(`/api/v1/operations/off-days?${sp}`, { token });
};

export const setOffDays = (
  body: { guardId: string; month: string; days: number[]; note?: string },
  token?: string,
) =>
  coreFetch<OffDay[]>('/api/v1/operations/off-days', {
    method: 'POST',
    body: JSON.stringify(body),
    token,
  });

export type BulkOffDayResult = {
  guardId: string;
  employeeNumber?: string | null;
  days: number[];
  error?: string;
};

/** Apply the same off days to several guards in one call. */
export const setOffDaysBulk = (
  body: { guardIds: string[]; month: string; days: number[]; note?: string },
  token?: string,
) =>
  coreFetch<BulkOffDayResult[]>('/api/v1/operations/off-days/bulk', {
    method: 'POST',
    body: JSON.stringify(body),
    token,
  });

export const deleteOffDay = (id: string, token?: string) =>
  coreFetch<{ deleted: boolean }>(`/api/v1/operations/off-days/${id}`, {
    method: 'DELETE',
    token,
  });

export const listGates = (
  params?: { siteId?: string; active?: boolean },
  token?: string,
) => {
  const sp = new URLSearchParams();
  if (params?.siteId) sp.set('siteId', params.siteId);
  if (typeof params?.active === 'boolean') {
    sp.set('active', String(params.active));
  }
  const q = sp.toString() ? `?${sp}` : '';
  return coreFetch<SiteGate[]>(`/api/v1/enterprise/gates${q}`, { token });
};

export const createGate = (
  body: {
    siteId: string;
    code: string;
    name: string;
    gateType?: GateType;
  },
  token?: string,
) =>
  coreFetch<SiteGate>('/api/v1/enterprise/gates', {
    method: 'POST',
    body: JSON.stringify(body),
    token,
  });

export const updateGate = (
  id: string,
  body: {
    code?: string;
    name?: string;
    gateType?: GateType;
    isActive?: boolean;
  },
  token?: string,
) =>
  coreFetch<SiteGate>(`/api/v1/enterprise/gates/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
    token,
  });

export const deleteGate = (id: string, token?: string) =>
  coreFetch<{ deleted: boolean }>(`/api/v1/enterprise/gates/${id}`, {
    method: 'DELETE',
    token,
  });

export const listDeployments = (token?: string) =>
  coreFetch<Deployment[]>('/api/v1/operations/deployments', { token });

export const createDeployment = (
  body: {
    guardId: string;
    siteId: string;
    /** Billable contract covering the site (ContractSite). */
    contractId: string;
    startDate: string;
    endDate?: string;
    /** Optional duty post within the site. */
    postId?: string | null;
  },
  token?: string,
) =>
  coreFetch<Deployment>('/api/v1/operations/deployments', {
    method: 'POST',
    body: JSON.stringify(body),
    token,
  });

export const endDeployment = (id: string, token?: string) =>
  coreFetch<Deployment>(`/api/v1/operations/deployments/${id}/end`, {
    method: 'POST',
    body: '{}',
    token,
  });

export const updateDeployment = (
  id: string,
  body: {
    guardId?: string;
    siteId?: string;
    contractId?: string;
    startDate?: string;
    endDate?: string | null;
    postId?: string | null;
  },
  token?: string,
) =>
  coreFetch<Deployment>(`/api/v1/operations/deployments/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
    token,
  });

export const deleteDeployment = (id: string, token?: string) =>
  coreFetch<{ deleted: boolean }>(`/api/v1/operations/deployments/${id}`, {
    method: 'DELETE',
    token,
  });

export const listShifts = (siteId?: string, token?: string) => {
  const q = siteId ? `?siteId=${encodeURIComponent(siteId)}` : '';
  return coreFetch<Shift[]>(`/api/v1/operations/shifts${q}`, { token });
};

export const createShift = (
  body: {
    siteId: string;
    name: string;
    startAt: string;
    endAt: string;
    instructions?: string;
    guardIds: string[];
    /** Non-guard staff (roles excluded from shifts are rejected). */
    employeeIds?: string[];
    supervisorId?: string;
    alertnessFrequencyMinutes?: number;
    /** Used to compare off-day calendar dates in the caller's timezone. */
    utcOffsetMinutes?: number;
  },
  token?: string,
) =>
  coreFetch<Shift>('/api/v1/operations/shifts', {
    method: 'POST',
    body: JSON.stringify(body),
    token,
  });

export const updateShift = (
  id: string,
  body: {
    name?: string;
    startAt?: string;
    endAt?: string;
    instructions?: string;
    supervisorId?: string;
    status?: string;
    alertnessFrequencyMinutes?: number;
  },
  token?: string,
) =>
  coreFetch<Shift>(`/api/v1/operations/shifts/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
    token,
  });

export const deleteShift = (id: string, token?: string) =>
  coreFetch<{ deleted: boolean }>(`/api/v1/operations/shifts/${id}`, {
    method: 'DELETE',
    token,
  });

/** One shift window in a month roster. */
export type MonthRosterWindow = {
  primaryGuardId?: string;
  date: string;
  startAt: string;
  endAt: string;
  utcOffsetMinutes: number;
};

export type MonthRosterDay = {
  date: string;
  status: 'CREATED' | 'SKIPPED';
  shiftId?: string;
  reason?: string;
  guardIds?: string[];
  employeeIds?: string[];
};

export type MonthRosterResult = {
  month: string;
  created: number;
  skipped: number;
  days: MonthRosterDay[];
};

/** Generate one shift per day window for a whole month. */
export const generateMonthRoster = (
  body: {
    siteId: string;
    name: string;
    month: string;
    windows: MonthRosterWindow[];
    guardIds: string[];
    employeeIds?: string[];
    supervisorId?: string;
    alertnessFrequencyMinutes?: number;
    instructions?: string;
  },
  token?: string,
) =>
  coreFetch<MonthRosterResult>('/api/v1/operations/shifts/month', {
    method: 'POST',
    body: JSON.stringify(body),
    token,
  });

export const listFieldAlerts = (
  params?: {
    siteId?: string;
    acknowledged?: boolean;
    escalationStage?: string;
  },
  token?: string,
) => {
  const sp = new URLSearchParams();
  if (params?.siteId) sp.set('siteId', params.siteId);
  if (typeof params?.acknowledged === 'boolean') {
    sp.set('acknowledged', String(params.acknowledged));
  }
  if (params?.escalationStage) {
    sp.set('escalationStage', params.escalationStage);
  }
  const q = sp.toString() ? `?${sp}` : '';
  return coreFetch<FieldAlert[]>(`/api/v1/attendance/field-alerts${q}`, {
    token,
  });
};

export const escalateFieldAlert = (id: string, token?: string) =>
  coreFetch<FieldAlert>(`/api/v1/attendance/field-alerts/${id}/escalate`, {
    method: 'POST',
    body: '{}',
    token,
  });

export const acknowledgeFieldAlert = (id: string, token?: string) =>
  coreFetch<FieldAlert>(`/api/v1/attendance/field-alerts/${id}/acknowledge`, {
    method: 'POST',
    body: '{}',
    token,
  });

/** Org-scoped guard attendance — requires operations.manage or attendance.manage. */
export const listAttendance = (
  params?: {
    siteId?: string;
    supervisorApproved?: boolean;
    from?: string;
    to?: string;
  },
  token?: string,
) => {
  const sp = new URLSearchParams();
  if (params?.siteId) sp.set('siteId', params.siteId);
  if (typeof params?.supervisorApproved === 'boolean') {
    sp.set('supervisorApproved', String(params.supervisorApproved));
  }
  if (params?.from) sp.set('from', params.from);
  if (params?.to) sp.set('to', params.to);
  const q = sp.toString() ? `?${sp}` : '';
  return coreFetch<AttendanceRecord[]>(`/api/v1/attendance${q}`, { token });
};

/** POST /attendance/:id/approve — supervisor verify; guard ≠ approver (SoD). */
export const approveAttendance = (id: string, token?: string) =>
  coreFetch<AttendanceRecord>(`/api/v1/attendance/${id}/approve`, {
    method: 'POST',
    body: '{}',
    token,
  });

export type SupervisorClockInResult = {
  id: string;
  guardId: string;
  siteId: string;
  clockInAt: string;
  clockOutAt?: string | null;
  syncStatus: string;
  geofenceVerified?: boolean;
  alertnessChecksScheduled?: number;
};

/** POST /attendance/supervisor-clock-in — manual punch when guard app fails. */
export const supervisorClockIn = (
  body: {
    guardId: string;
    siteId: string;
    shiftId?: string;
    remarks?: string;
    gps?: { latitude: number; longitude: number; gpsTime?: string };
  },
  token?: string,
) =>
  coreFetch<SupervisorClockInResult>(
    '/api/v1/attendance/supervisor-clock-in',
    {
      method: 'POST',
      body: JSON.stringify(body),
      token,
    },
  );

/**
 * Pending alertness checks (SCHEDULED). Non-guard supervisors see org-wide;
 * guards without guardId see only their own (mobile self-service).
 */
export const listPendingAlertness = (
  params?: { guardId?: string },
  token?: string,
) => {
  const sp = new URLSearchParams();
  if (params?.guardId) sp.set('guardId', params.guardId);
  const q = sp.toString() ? `?${sp}` : '';
  return coreFetch<PendingAlertness[]>(
    `/api/v1/attendance/alertness/pending${q}`,
    { token },
  );
};

/** Either a single check or a generated series (when frequencyMinutes is set). */
export type ScheduleAlertnessResult = {
  referenceNumber?: string;
  series?: boolean;
  scheduled?: number;
  frequencyMinutes?: number;
  skipped?: boolean;
};

export const scheduleAlertness = (
  body: {
    guardId: string;
    siteId: string;
    shiftId?: string;
    /** Required unless frequencyMinutes is given. */
    scheduledAt?: string;
    frequencyMinutes?: number;
  },
  token?: string,
) =>
  coreFetch<ScheduleAlertnessResult>('/api/v1/attendance/alertness/schedule', {
    method: 'POST',
    body: JSON.stringify(body),
    token,
  });

export const markAlertnessMissed = (
  id: string,
  options?: { supervisorRemarks?: string; token?: string },
) =>
  coreFetch<PendingAlertness & { supervisorRemarks?: string | null }>(
    `/api/v1/attendance/alertness/${id}/missed`,
    {
      method: 'POST',
      body: JSON.stringify({
        ...(options?.supervisorRemarks?.trim()
          ? { supervisorRemarks: options.supervisorRemarks.trim() }
          : {}),
      }),
      token: options?.token,
    },
  );

export type AlertnessScanMissedResult = {
  markedMissed: number;
  referenceNumbers: string[];
};

export const scanMissedAlertness = (
  graceMinutes = 0,
  token?: string,
) => {
  const q =
    graceMinutes > 0
      ? `?graceMinutes=${encodeURIComponent(String(graceMinutes))}`
      : '';
  return coreFetch<AlertnessScanMissedResult>(
    `/api/v1/attendance/alertness/scan-missed${q}`,
    { method: 'POST', token },
  );
};

/** Append-only electronic occurrence book — current versions only. */
export type OccurrenceEntry = {
  id: string;
  siteId: string;
  siteCode?: string;
  siteName?: string;
  category: string;
  description: string;
  version: number;
  isCurrent: boolean;
  correctionReason?: string | null;
  officerId?: string | null;
  officerName?: string | null;
  approvedBy?: string | null;
  approvedByName?: string | null;
  recordedAt: string;
  createdAt: string;
};

/** One version in occurrence lineage (GET …/history). */
export type OccurrenceHistoryVersion = {
  id: string;
  version: number;
  isCurrent: boolean;
  category: string;
  description: string;
  correctionReason?: string | null;
  officerId?: string | null;
  officerName?: string | null;
  recordedAt: string;
  createdAt: string;
  parentEntryId?: string | null;
  approvedBy?: string | null;
  approvedByName?: string | null;
};

/** EOB event category catalog entry (design §30 taxonomy). */
export type EobCategoryOption = { value: string; label: string };

export const listEobCategoryOptions = (token?: string) =>
  coreFetch<EobCategoryOption[]>(
    '/api/v1/occurrence-book/category-options',
    { token },
  );

export const listOccurrenceEntries = (
  params?: { siteId?: string },
  token?: string,
) => {
  const sp = new URLSearchParams();
  if (params?.siteId) sp.set('siteId', params.siteId);
  const q = sp.toString() ? `?${sp}` : '';
  return coreFetch<OccurrenceEntry[]>(`/api/v1/occurrence-book${q}`, {
    token,
  });
};

export const createOccurrenceEntry = (
  body: {
    siteId: string;
    category: string;
    description: string;
    recordedAt: string;
    gps?: {
      latitude: number;
      longitude: number;
      accuracyMeters?: number;
      source?: string;
    };
  },
  token?: string,
) =>
  coreFetch<OccurrenceEntry>('/api/v1/occurrence-book', {
    method: 'POST',
    body: JSON.stringify(body),
    token,
  });

/** Append-only correction — original marked non-current; new version created. */
export const correctOccurrenceEntry = (
  id: string,
  body: { reason: string; description: string; category?: string },
  token?: string,
) =>
  coreFetch<OccurrenceEntry>(`/api/v1/occurrence-book/${id}/correct`, {
    method: 'POST',
    body: JSON.stringify(body),
    token,
  });

/** Second-person approve current entry (recorder ≠ approver). */
export const approveOccurrenceEntry = (id: string, token?: string) =>
  coreFetch<OccurrenceEntry>(`/api/v1/occurrence-book/${id}/approve`, {
    method: 'POST',
    token,
  });

export const updateOccurrenceEntry = (
  id: string,
  body: { category?: string; description?: string; recordedAt?: string },
  token?: string,
) =>
  coreFetch<OccurrenceEntry>(`/api/v1/occurrence-book/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
    token,
  });

export const deleteOccurrenceEntry = (id: string, token?: string) =>
  coreFetch<{ deleted: boolean }>(`/api/v1/occurrence-book/${id}`, {
    method: 'DELETE',
    token,
  });

/** Full version lineage (accepts current or superseded id). */
export const getOccurrenceHistory = (id: string, token?: string) =>
  coreFetch<OccurrenceHistoryVersion[]>(
    `/api/v1/occurrence-book/${id}/history`,
    { token },
  );

/** Patrol checkpoint (QR/NFC/GPS) — create/list requires operations.manage. */
export type Checkpoint = {
  id: string;
  siteId: string;
  siteCode?: string;
  siteName?: string;
  code: string;
  name: string;
  zone?: string | null;
  qrCode?: string | null;
  nfcTagId?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  isActive: boolean;
  createdAt?: string;
};

/** Recent patrol scan — list requires operations.manage or attendance.manage. */
export type PatrolScan = {
  id: string;
  guardId: string;
  siteId: string;
  siteCode?: string | null;
  siteName?: string | null;
  checkpointId: string;
  checkpointCode?: string;
  checkpointName?: string;
  checkpointZone?: string | null;
  scannedAt: string;
  method: string;
  latitude?: number | null;
  longitude?: number | null;
  syncStatus?: string;
  checkpoint?: { code: string; name: string; zone?: string | null };
};

export const listCheckpoints = (siteId?: string, token?: string) => {
  const q = siteId ? `?siteId=${encodeURIComponent(siteId)}` : '';
  return coreFetch<Checkpoint[]>(`/api/v1/operations/checkpoints${q}`, {
    token,
  });
};

export const createCheckpoint = (
  body: {
    siteId: string;
    code: string;
    name: string;
    zone?: string;
    qrCode?: string;
    nfcTagId?: string;
    latitude?: number;
    longitude?: number;
  },
  token?: string,
) =>
  coreFetch<Checkpoint>('/api/v1/operations/checkpoints', {
    method: 'POST',
    body: JSON.stringify(body),
    token,
  });

export const listPatrolScans = (siteId?: string, token?: string) => {
  const q = siteId ? `?siteId=${encodeURIComponent(siteId)}` : '';
  return coreFetch<PatrolScan[]>(`/api/v1/attendance/patrols${q}`, { token });
};

export type PatrolRouteCoverage = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
export type PatrolSlaStatus = 'OK' | 'ON_TRACK' | 'LATE' | 'MISSED';

export type PatrolRoute = {
  id: string;
  siteId: string;
  siteCode?: string;
  siteName?: string;
  name: string;
  checkpointIds: string[];
  checkpoints: { id: string; code: string; name: string }[];
  checkpointCount: number;
  scannedToday: number;
  coverageStatus: PatrolRouteCoverage;
  slaStatus: PatrolSlaStatus;
  dueMinutesFromMidnight: number;
  dueAt: string;
  openPatrolAlertId?: string | null;
  isActive: boolean;
  createdAt: string;
};

export type PatrolScanMissedResult = {
  markedMissed: number;
  routeIds: string[];
  routeNames: string[];
};

export const listPatrolRoutes = (siteId?: string, token?: string) => {
  const q = siteId ? `?siteId=${encodeURIComponent(siteId)}` : '';
  return coreFetch<PatrolRoute[]>(`/api/v1/operations/patrol-routes${q}`, {
    token,
  });
};

export const createPatrolRoute = (
  body: {
    siteId: string;
    name: string;
    checkpointIds: string[];
    dueMinutesFromMidnight?: number;
  },
  token?: string,
) =>
  coreFetch<PatrolRoute>('/api/v1/operations/patrol-routes', {
    method: 'POST',
    body: JSON.stringify(body),
    token,
  });

/** Mark past-due incomplete routes MISSED + FieldAlert PATROL_MISSED. */
export const scanMissedPatrolRoutes = (
  graceMinutes = 0,
  token?: string,
) => {
  const q =
    graceMinutes > 0
      ? `?graceMinutes=${encodeURIComponent(String(graceMinutes))}`
      : '';
  return coreFetch<PatrolScanMissedResult>(
    `/api/v1/operations/patrol-routes/scan-missed${q}`,
    { method: 'POST', token },
  );
};

export const markPatrolRouteMissed = (id: string, token?: string) =>
  coreFetch<PatrolRoute>(`/api/v1/operations/patrol-routes/${id}/mark-missed`, {
    method: 'POST',
    token,
  });

/** Incident — create/list/status require `incidents.manage`. */
export type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type IncidentStatus =
  | 'OPEN'
  | 'INVESTIGATING'
  | 'RESOLVED'
  | 'CLOSED';

export type IncidentCategoryOption = { value: string; label: string };
export type IncidentOfficerOption = {
  id: string;
  fullName: string;
  email: string;
};

export type Incident = {
  id: string;
  incidentNumber: string;
  siteId: string;
  siteCode?: string;
  siteName?: string;
  category: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  title: string;
  description: string;
  reporterId: string;
  reporterName?: string | null;
  assignedTo?: string | null;
  assignedToName?: string | null;
  locationDescription?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  actionTaken?: string | null;
  resolution?: string | null;
  occurredAt: string;
  deviceReportedAt?: string | null;
  resolvedAt?: string | null;
  resolvedBy?: string | null;
  resolvedByName?: string | null;
  closedBy?: string | null;
  closedByName?: string | null;
  closedAt?: string | null;
  closureApprovalNote?: string | null;
  createdAt: string;
  allowedNextStatuses?: IncidentStatus[];
  blockedReason?: string;
  requiredRoleHint?: string;
};

export const listIncidents = (
  params?: { siteId?: string },
  token?: string,
) => {
  const sp = new URLSearchParams();
  if (params?.siteId) sp.set('siteId', params.siteId);
  const q = sp.toString() ? `?${sp}` : '';
  return coreFetch<Incident[]>(`/api/v1/incidents${q}`, { token });
};

export const createIncident = (
  body: {
    siteId: string;
    category: string;
    title: string;
    description: string;
    severity: IncidentSeverity;
    locationDescription?: string;
    assignedTo?: string;
    occurredAt?: string;
    latitude?: number;
    longitude?: number;
  },
  token?: string,
) =>
  coreFetch<Incident>('/api/v1/incidents', {
    method: 'POST',
    body: JSON.stringify(body),
    token,
  });

export const updateIncidentStatus = (
  id: string,
  body: {
    status: IncidentStatus;
    assignedTo?: string | null;
    actionTaken?: string;
    resolution?: string;
    closureApprovalNote?: string;
  },
  token?: string,
) =>
  coreFetch<Incident>(`/api/v1/incidents/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify(body),
    token,
  });

export const updateIncident = (
  id: string,
  body: {
    siteId?: string;
    category?: string;
    title?: string;
    description?: string;
    severity?: IncidentSeverity;
    locationDescription?: string;
    assignedTo?: string | null;
    occurredAt?: string;
    actionTaken?: string;
    resolution?: string;
  },
  token?: string,
) =>
  coreFetch<Incident>(`/api/v1/incidents/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
    token,
  });

export const deleteIncident = (id: string, token?: string) =>
  coreFetch<{ deleted: boolean }>(`/api/v1/incidents/${id}`, {
    method: 'DELETE',
    token,
  });

export const listIncidentCategoryOptions = (token?: string) =>
  coreFetch<IncidentCategoryOption[]>(
    '/api/v1/incidents/category-options',
    { token },
  );

export const listIncidentOfficerOptions = (token?: string) =>
  coreFetch<IncidentOfficerOption[]>('/api/v1/incidents/officer-options', {
    token,
  });

/** Module 34-A — Branch / Field Ops reports pack */
export type BranchOpsReport = {
  organizationId: string;
  period: { from: string; to: string };
  siteId?: string | null;
  summary: {
    sitesInScope: number;
    activeDeployments: number;
    openPunchesNow: number;
  };
  attendance: {
    clockInsInPeriod: number;
    clockOutsInPeriod: number;
    supervisorApprovedInPeriod: number;
    pendingApprovalNow: number;
    geofenceWarningsInPeriod: number;
  };
  alertness: {
    scheduledInPeriod: number;
    confirmed: number;
    late: number;
    missed: number;
    cancelled: number;
    confirmationRatePercent: number;
    byStatus: Record<string, number>;
  };
  fieldAlerts: {
    raisedInPeriod: number;
    openNow: number;
    acknowledgedInPeriod: number;
    byType: Record<string, number>;
    byEscalationStage: Record<string, number>;
  };
  patrols: {
    scansInPeriod: number;
    patrolIssuesInPeriod: number;
    patrolMissedAlertsInPeriod: number;
  };
  incidents: {
    openedInPeriod: number;
    openNow: number;
    criticalOpenNow: number;
    bySeverity: Record<string, number>;
  };
  eob: {
    entriesInPeriod: number;
    pendingApprovalNow: number;
  };
  visitors: {
    appointmentsInPeriod: number;
    gateAllowed: number;
    gateDenied: number;
    gateExits: number;
  };
  cctv: {
    openAlertsNow: number;
    eventsInPeriod: number;
    triagedInPeriod: number;
  };
  bySite: Array<{
    siteId: string;
    siteCode: string;
    siteName: string;
    clockIns: number;
    alertnessMissed: number;
    fieldAlerts: number;
    patrolScans: number;
    incidentsOpened: number;
    eobEntries: number;
    visitorDenied: number;
  }>;
  generatedAt: string;
  notes: string[];
};

/** GET /operations/reports?from=&to=&siteId= */
export const getBranchOpsReport = (
  params?: { from?: string; to?: string; siteId?: string },
  token?: string,
) => {
  const sp = new URLSearchParams();
  if (params?.from) sp.set('from', params.from);
  if (params?.to) sp.set('to', params.to);
  if (params?.siteId) sp.set('siteId', params.siteId);
  const q = sp.toString() ? `?${sp}` : '';
  return coreFetch<BranchOpsReport>(`/api/v1/operations/reports${q}`, {
    token,
  });
};

export type BranchDeskSummary = {
  deployedGuards: number;
  parkingDenies24h: number;
  inspectionNotes: number;
  pendingPettyCash: number;
  generatedAt: string;
  notes: string[];
};

export type BranchStaffRow = {
  id: string;
  guardId: string;
  employeeNumber: string;
  fullName: string;
  guardStatus: string;
  phone: string | null;
  siteId: string;
  siteCode: string | null;
  siteName: string | null;
  startDate: string;
  deploymentStatus: string;
};

/** Portal 35.23 — managed branch staff register (workforce employees in scope). */
export type BranchStaffMember = {
  id: string;
  employeeNumber: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  department: string | null;
  employmentType: 'GUARD' | 'SUPERVISOR' | 'ADMIN' | 'OTHER';
  status: 'ACTIVE' | 'ON_LEAVE' | 'SUSPENDED' | 'TERMINATED';
  hireDate: string | null;
  branchId: string | null;
  branchCode: string | null;
  branchName: string | null;
  guardId: string | null;
  guardStatus: string | null;
  siteId: string | null;
  siteCode: string | null;
  siteName: string | null;
  hasLogin: boolean;
  canEdit: boolean;
};

export type BranchStaffPack = {
  rows: BranchStaffMember[];
  branches: { id: string; code: string; name: string; isActive: boolean }[];
  summary: {
    total: number;
    active: number;
    onLeave: number;
    suspended: number;
    guards: number;
  };
  canManage: boolean;
  notes: string[];
};

export const listBranchStaff = (
  params?: {
    branchId?: string;
    status?: string;
    employmentType?: string;
    q?: string;
  },
  token?: string,
) => {
  const sp = new URLSearchParams();
  if (params?.branchId) sp.set('branchId', params.branchId);
  if (params?.status) sp.set('status', params.status);
  if (params?.employmentType) sp.set('employmentType', params.employmentType);
  if (params?.q) sp.set('q', params.q);
  const q = sp.toString() ? `?${sp}` : '';
  return coreFetch<BranchStaffPack>(`/api/v1/operations/branch-staff${q}`, {
    token,
  });
};

export const createBranchStaffMember = (
  body: {
    fullName: string;
    employeeNumber?: string;
    email?: string;
    phone?: string;
    employmentType?: 'GUARD' | 'SUPERVISOR' | 'ADMIN' | 'OTHER';
    department?: string;
    branchId?: string;
    hireDate?: string;
  },
  token?: string,
) =>
  coreFetch<BranchStaffMember>('/api/v1/operations/branch-staff', {
    method: 'POST',
    body: JSON.stringify(body),
    token,
  });

export const updateBranchStaffMember = (
  id: string,
  body: {
    fullName?: string;
    email?: string | null;
    phone?: string | null;
    employmentType?: 'GUARD' | 'SUPERVISOR' | 'ADMIN' | 'OTHER';
    department?: string | null;
    branchId?: string;
    status?: 'ACTIVE' | 'ON_LEAVE' | 'SUSPENDED';
  },
  token?: string,
) =>
  coreFetch<BranchStaffMember>(`/api/v1/operations/branch-staff/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
    token,
  });

export const deleteBranchStaffMember = (id: string, token?: string) =>
  coreFetch<{ deleted: boolean }>(`/api/v1/operations/branch-staff/${id}`, {
    method: 'DELETE',
    token,
  });

/** Supervisor site visit (self clock-in/out at an assigned site). */
export type SupervisorAttendance = {
  id: string;
  userId: string;
  employeeId?: string | null;
  fullName?: string | null;
  siteId: string;
  siteCode?: string | null;
  siteName?: string | null;
  clockInAt: string;
  clockOutAt?: string | null;
  clockInGeofence?: string | null;
  clockInDistanceM?: number | null;
  clockOutGeofence?: string | null;
  clockOutDistanceM?: number | null;
  remarks?: string | null;
  duplicate?: boolean;
};

export const listSupervisorVisits = (
  params?: { siteId?: string },
  token?: string,
) => {
  const q = params?.siteId
    ? `?${new URLSearchParams({ siteId: params.siteId })}`
    : '';
  return coreFetch<SupervisorAttendance[]>(
    `/api/v1/attendance/supervisor-visits${q}`,
    { token },
  );
};

export type BranchInspectionRow = {
  id: string;
  siteId: string;
  category: string;
  description: string;
  officerId: string;
  recordedAt: string;
  approvedBy: string | null;
  siteCode: string | null;
  siteName: string | null;
  officerName: string | null;
  approvedByName: string | null;
};

export type BranchParkingMonitor = {
  occupancy: {
    occupied: number;
    spacesActive: number;
    utilizationPct: number | null;
  };
  entries: {
    id: string;
    siteId: string;
    plateNumber: string;
    direction: string;
    decision: string;
    recordedAt: string;
    siteCode: string | null;
    siteName: string | null;
  }[];
  openViolations: {
    id: string;
    siteId: string;
    plateNumber: string;
    violationType: string;
    status: string;
    createdAt: string;
    siteCode: string | null;
    siteName: string | null;
  }[];
  notes: string[];
};

/** Portal 35.23 — thin billable contract picker for deployments (no fees). */
export type DeploymentContractOption = {
  id: string;
  contractNumber: string;
  title: string;
  status: string;
  customerId: string;
  customerCode: string;
  customerName: string;
  siteIds: string[];
  sites: { id: string; code: string; name: string }[];
};

export const listDeploymentContractOptions = (token?: string) =>
  coreFetch<{ rows: DeploymentContractOption[]; notes: string[] }>(
    '/api/v1/operations/contract-options',
    { token },
  );

export const getBranchDeskSummary = (token?: string) =>
  coreFetch<BranchDeskSummary>('/api/v1/operations/desk-summary', { token });

export const getBranchStaffRoster = (token?: string) =>
  coreFetch<{ rows: BranchStaffRow[]; notes: string[] }>(
    '/api/v1/operations/staff',
    { token },
  );

export const getBranchInspections = (token?: string) =>
  coreFetch<{ rows: BranchInspectionRow[]; notes: string[] }>(
    '/api/v1/operations/inspections',
    { token },
  );

export const getBranchParkingMonitor = (token?: string) =>
  coreFetch<BranchParkingMonitor>('/api/v1/operations/parking-monitor', {
    token,
  });

export const listBranchPettyCash = (token?: string) =>
  coreFetch<{
    rows: import('./finance').PettyCashVoucher[];
    branches: { id: string; code: string; name: string }[];
    notes: string[];
  }>('/api/v1/operations/petty-cash', { token });

export const requestBranchPettyCash = (
  body: {
    amount: number;
    purpose: string;
    category: string;
    branchId?: string;
    department?: string;
  },
  token?: string,
) =>
  coreFetch<import('./finance').PettyCashVoucher>(
    '/api/v1/operations/petty-cash',
    { method: 'POST', body: JSON.stringify(body), token },
  );



export const currentAdminProfile = () =>
  coreFetch<import('@pssms/auth').SessionUser>('/api/v1/auth/me');

export const siteRelief = (siteId: string, guardIds?: string[]) =>
  coreFetch<string[]>(`/api/v1/operations/shifts/relief/${encodeURIComponent(siteId)}`,
    guardIds ? { method: 'POST', body: JSON.stringify({ guardIds }) } : {});

export const transferGuard = (shift: Shift, assignmentId: string, replacementGuardId: string) =>
  coreFetch<Shift>(`/api/v1/operations/shifts/${shift.id}/assignments/${assignmentId}/replace`, {
    method: 'POST',
    body: JSON.stringify({ replacementGuardId, utcOffsetMinutes: new Date(shift.startAt).getTimezoneOffset() }),
  });
