import { newClientEventId } from '@/lib/uuid';
import { enqueueLocationPing } from '@/offline/outbox';
import { getCachedDuty } from '@/services/duty';
import { getOpenAttendanceId } from '@/services/duty-state';
import { getFieldGps } from '@/services/location';
import { flushOutbox } from '@/services/sync';

/**
 * LINDO — on-duty location ping.
 *
 * One fix every 15 minutes while the guard has an open attendance, queued in
 * the offline outbox so a lost signal does not lose the ping. Only LIVE fixes
 * are queued: a cached or demo fallback fix would be recorded as UNKNOWN by
 * the server and is not worth the traffic.
 *
 * Limitation (documented in docs/lindo-geofence-plan.md): the timer only runs
 * while the app is open and focused. Background tracking needs a new
 * ACCESS_BACKGROUND_LOCATION permission and store review (Awamu 4).
 */
export const DUTY_PING_INTERVAL_MS = 15 * 60_000;

let timer: ReturnType<typeof setInterval> | null = null;
let inFlight = false;

export async function sendDutyPing(): Promise<boolean> {
  if (inFlight) return false;
  inFlight = true;
  try {
    const attendanceId = await getOpenAttendanceId();
    if (!attendanceId) return false;

    const duty = await getCachedDuty();
    const siteId = duty?.site?.id;
    if (!siteId) return false;

    const gps = await getFieldGps({ allowFallback: false }).catch(() => null);
    if (!gps || gps.source !== 'live') return false;

    await enqueueLocationPing({
      clientEventId: newClientEventId(),
      deviceTime: new Date().toISOString(),
      siteId,
      attendanceId,
      latitude: gps.latitude,
      longitude: gps.longitude,
      accuracyMeters: gps.accuracyMeters,
      gpsSource: gps.source,
    });
    await flushOutbox().catch(() => undefined);
    return true;
  } catch {
    return false;
  } finally {
    inFlight = false;
  }
}

/** Start the 15-minute ping loop (no-op when already running). */
export function startDutyPing(): void {
  if (timer) return;
  timer = setInterval(() => {
    void sendDutyPing();
  }, DUTY_PING_INTERVAL_MS);
}

export function stopDutyPing(): void {
  if (!timer) return;
  clearInterval(timer);
  timer = null;
}
