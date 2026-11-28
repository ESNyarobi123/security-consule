import {
  DEVICE_TIME_DISCLAIMER,
  GPS_DISCLAIMER,
} from '@/constants/config';
import { evaluateGeofence, type GeofenceEvaluation } from '@/lib/geo';
import { newClientEventId } from '@/lib/uuid';
import { enqueueClockIn, findPendingClockIn } from '@/offline/outbox';
import type { OutboxRow } from '@/offline/types';
import { getMyDuty } from '@/services/duty';
import {
  formatGpsLabel,
  getFieldGps,
  type FieldGps,
} from '@/services/location';
import { resolveDutySite } from '@/services/sites';

/**
 * Enqueue a CLOCK_IN for offline-first sync.
 * Uses assigned duty site + shift (not a hardcoded warehouse code).
 */
export async function enqueueDemoClockIn(): Promise<{
  row: OutboxRow;
  gps: FieldGps;
  disclaimer: string;
  /** LINDO — what the app expects the server to record. */
  geofence: GeofenceEvaluation;
}> {
  const [site, duty, gps] = await Promise.all([
    resolveDutySite(),
    getMyDuty().catch(() => null),
    getFieldGps({ allowFallback: true }),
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

  // Review 2026-11-25 (HIGH): re-pressing "Clock in" while a CLOCK_IN for
  // this site is still queued must not mint a second, distinct event — the
  // server would accept both (unique clientEventId) and the guard would end
  // up double-clocked-in. Hand back the queued row instead.
  const pending = await findPendingClockIn(site.id, duty?.shift?.id);
  if (pending) {
    return {
      row: pending,
      gps,
      disclaimer: `${DEVICE_TIME_DISCLAIMER} ${GPS_DISCLAIMER}`,
      geofence: fence,
    };
  }

  const clientEventId = newClientEventId();
  const deviceTime = new Date().toISOString();

  const row = await enqueueClockIn({
    clientEventId,
    deviceTime,
    siteId: site.id,
    shiftId: duty?.shift?.id,
    latitude: gps.latitude,
    longitude: gps.longitude,
    accuracyMeters: gps.accuracyMeters,
    gpsSource: gps.source,
  });

  return {
    row,
    gps,
    disclaimer: `${DEVICE_TIME_DISCLAIMER} ${GPS_DISCLAIMER}`,
    geofence: fence,
  };
}

export { formatGpsLabel };
