/**
 * Local sync outbox statuses (mirror field/sync result + in-flight).
 * Server returns ACCEPTED | DUPLICATE | REJECTED; PENDING/SYNCING are client-only.
 */
export type OutboxStatus =
  | 'PENDING'
  | 'SYNCING'
  | 'ACCEPTED'
  | 'DUPLICATE'
  | 'REJECTED';

export type FieldEventType =
  | 'CLOCK_IN'
  | 'ALERTNESS_CONFIRM'
  | 'PATROL_SCAN'
  | 'PATROL_ISSUE'
  | 'INCIDENT'
  | 'CLOCK_OUT'
  | 'LOCATION_PING';

export type OutboxRow = {
  id: number;
  clientEventId: string;
  eventType: FieldEventType;
  deviceTime: string;
  payloadJson: string;
  status: OutboxStatus;
  serverId: string | null;
  serverMessage: string | null;
  createdAt: string;
  updatedAt: string;
};

export type EnqueueClockInInput = {
  clientEventId: string;
  deviceTime: string;
  siteId: string;
  shiftId?: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
  gpsSource?: string;
};

export type EnqueueAlertnessConfirmInput = {
  clientEventId: string;
  deviceTime: string;
  alertnessCheckId: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
  gpsSource?: string;
};

export type EnqueuePatrolScanInput = {
  clientEventId: string;
  deviceTime: string;
  siteId: string;
  checkpointId: string;
  routeId?: string;
  qrOrNfcCode: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
  gpsSource?: string;
  method: 'QR';
};

export type EnqueuePatrolIssueInput = {
  clientEventId: string;
  deviceTime: string;
  siteId: string;
  routeId: string;
  checkpointId?: string;
  title: string;
  description: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
  gpsSource?: string;
};

export type EnqueueIncidentInput = {
  clientEventId: string;
  deviceTime: string;
  siteId: string;
  category: string;
  title: string;
  description: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
  gpsSource?: string;
};

export type EnqueueClockOutInput = {
  clientEventId: string;
  deviceTime: string;
  attendanceId: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
  gpsSource?: string;
};

export type EnqueueLocationPingInput = {
  clientEventId: string;
  deviceTime: string;
  siteId: string;
  attendanceId?: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
  gpsSource?: string;
};
