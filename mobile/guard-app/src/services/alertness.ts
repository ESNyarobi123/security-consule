import { evaluateGeofence, type GeofenceEvaluation } from '@/lib/geo';
import { newClientEventId } from '@/lib/uuid';
import { enqueueAlertnessConfirm } from '@/offline/outbox';
import type { OutboxRow } from '@/offline/types';
import { apiRequest } from '@/services/api';
import { getCachedDuty } from '@/services/duty';
import {
  formatGpsLabel,
  getFieldGps,
  type FieldGps,
} from '@/services/location';

export type PendingAlertnessCheck = {
  id: string;
  guardId: string;
  siteId: string;
  scheduledAt: string;
  status: string;
  referenceNumber?: string | null;
  /** Module 10-A — confirm after due records LATE */
  pastDue?: boolean;
};

export async function fetchPendingAlertness(): Promise<PendingAlertnessCheck[]> {
  const rows = await apiRequest<PendingAlertnessCheck[]>(
    '/attendance/alertness/pending',
  );
  return Array.isArray(rows) ? rows : [];
}

export type AlertnessHistoryRow = {
  id: string;
  scheduledAt: string;
  confirmedAt?: string | null;
  status: string;
  siteName?: string | null;
  siteCode?: string | null;
};

export async function fetchAlertnessHistory(
  take = 8,
): Promise<AlertnessHistoryRow[]> {
  const rows = await apiRequest<AlertnessHistoryRow[]>(
    `/attendance/alertness/history?take=${take}`,
  );
  return Array.isArray(rows) ? rows : [];
}

export async function enqueueConfirmAlertness(
  alertnessCheckId: string,
): Promise<{ row: OutboxRow; gps: FieldGps; geofence: GeofenceEvaluation }> {
  const [gps, duty] = await Promise.all([
    getFieldGps({ allowFallback: true }),
    getCachedDuty().catch(() => null),
  ]);
  const fence = evaluateGeofence({
    latitude: gps.latitude,
    longitude: gps.longitude,
    siteLatitude: duty?.site?.latitude ?? null,
    siteLongitude: duty?.site?.longitude ?? null,
    radiusM: duty?.site?.geofenceRadiusM ?? null,
    accuracyM: gps.accuracyMeters,
    gpsSource: gps.source,
  });
  const row = await enqueueAlertnessConfirm({
    clientEventId: newClientEventId(),
    deviceTime: new Date().toISOString(),
    alertnessCheckId,
    latitude: gps.latitude,
    longitude: gps.longitude,
    accuracyMeters: gps.accuracyMeters,
    gpsSource: gps.source,
  });
  return { row, gps, geofence: fence };
}

export { formatGpsLabel };
