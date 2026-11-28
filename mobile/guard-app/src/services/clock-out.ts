import { evaluateGeofence, type GeofenceEvaluation } from '@/lib/geo';
import { newClientEventId } from '@/lib/uuid';
import { enqueueClockOut } from '@/offline/outbox';
import type { OutboxRow } from '@/offline/types';
import { getCachedDuty } from '@/services/duty';
import { getOpenAttendanceId } from '@/services/duty-state';
import {
  formatGpsLabel,
  getFieldGps,
  type FieldGps,
} from '@/services/location';

/**
 * Enqueue CLOCK_OUT for the open attendance from last synced CLOCK_IN.
 * GPS prefers live fix; may use cached or warehouse fallback.
 */
export async function enqueueDemoClockOut(): Promise<{
  row: OutboxRow;
  gps: FieldGps;
  /** LINDO — what the app expects the server to record at clock-out. */
  geofence: GeofenceEvaluation;
}> {
  const attendanceId = await getOpenAttendanceId();
  if (!attendanceId) {
    throw new Error(
      'No open attendance — sync a CLOCK_IN first (or clock in again).',
    );
  }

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

  const row = await enqueueClockOut({
    clientEventId: newClientEventId(),
    deviceTime: new Date().toISOString(),
    attendanceId,
    latitude: gps.latitude,
    longitude: gps.longitude,
    accuracyMeters: gps.accuracyMeters,
    gpsSource: gps.source,
  });

  return { row, gps, geofence: fence };
}

export { formatGpsLabel };
