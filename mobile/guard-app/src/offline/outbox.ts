import { getStoredUser } from '@/services/auth-store';
import { getDb } from './db';
import type {
  EnqueueAlertnessConfirmInput,
  EnqueueClockInInput,
  EnqueueClockOutInput,
  EnqueueIncidentInput,
  EnqueueLocationPingInput,
  EnqueuePatrolIssueInput,
  EnqueuePatrolScanInput,
  OutboxRow,
  OutboxStatus,
} from './types';

type SqlRow = {
  id: number;
  client_event_id: string;
  event_type: string;
  device_time: string;
  payload_json: string;
  status: string;
  server_id: string | null;
  server_message: string | null;
  owner_id: string | null;
  created_at: string;
  updated_at: string;
};

function mapRow(row: SqlRow): OutboxRow {
  return {
    id: row.id,
    clientEventId: row.client_event_id,
    eventType: row.event_type as OutboxRow['eventType'],
    deviceTime: row.device_time,
    payloadJson: row.payload_json,
    status: row.status as OutboxStatus,
    serverId: row.server_id,
    serverMessage: row.server_message,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** The guard this device is signed in as, or null before login. */
async function currentOwnerId(): Promise<string | null> {
  const user = await getStoredUser();
  return user?.id ?? null;
}

/** LINDO — carry the fix quality so the server can trust (or distrust) it. */
function gpsPayload(input: {
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
  gpsSource?: string;
}) {
  return {
    latitude: input.latitude,
    longitude: input.longitude,
    ...(input.accuracyMeters != null
      ? { accuracyMeters: input.accuracyMeters }
      : {}),
    ...(input.gpsSource ? { source: input.gpsSource } : {}),
  };
}

async function insertEvent(
  clientEventId: string,
  eventType: OutboxRow['eventType'],
  deviceTime: string,
  payload: Record<string, unknown>,
): Promise<OutboxRow> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO sync_outbox
      (client_event_id, event_type, device_time, payload_json, status, owner_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'PENDING', ?, ?, ?)`,
    [
      clientEventId,
      eventType,
      deviceTime,
      JSON.stringify(payload),
      await currentOwnerId(),
      now,
      now,
    ],
  );
  const row = await db.getFirstAsync<SqlRow>(
    'SELECT * FROM sync_outbox WHERE client_event_id = ?',
    [clientEventId],
  );
  if (!row) throw new Error(`Failed to read enqueued ${eventType}`);
  return mapRow(row);
}

export async function enqueueClockIn(
  input: EnqueueClockInInput,
): Promise<OutboxRow> {
  return insertEvent(input.clientEventId, 'CLOCK_IN', input.deviceTime, {
    siteId: input.siteId,
    shiftId: input.shiftId,
    method: 'MOBILE_GPS',
    gps: gpsPayload(input),
  });
}

export async function enqueueAlertnessConfirm(
  input: EnqueueAlertnessConfirmInput,
): Promise<OutboxRow> {
  return insertEvent(
    input.clientEventId,
    'ALERTNESS_CONFIRM',
    input.deviceTime,
    {
      alertnessCheckId: input.alertnessCheckId,
      method: 'MOBILE_GPS',
      gps: gpsPayload(input),
    },
  );
}

export async function enqueuePatrolScan(
  input: EnqueuePatrolScanInput,
): Promise<OutboxRow> {
  return insertEvent(input.clientEventId, 'PATROL_SCAN', input.deviceTime, {
    siteId: input.siteId,
    checkpointId: input.checkpointId,
    routeId: input.routeId,
    method: input.method,
    qrOrNfcCode: input.qrOrNfcCode,
    gps: gpsPayload(input),
  });
}

export async function enqueuePatrolIssue(
  input: EnqueuePatrolIssueInput,
): Promise<OutboxRow> {
  return insertEvent(input.clientEventId, 'PATROL_ISSUE', input.deviceTime, {
    siteId: input.siteId,
    routeId: input.routeId,
    checkpointId: input.checkpointId,
    title: input.title,
    description: input.description,
    severity: input.severity,
    gps: gpsPayload(input),
  });
}

export async function enqueueIncident(
  input: EnqueueIncidentInput,
): Promise<OutboxRow> {
  return insertEvent(input.clientEventId, 'INCIDENT', input.deviceTime, {
    siteId: input.siteId,
    category: input.category,
    title: input.title,
    description: input.description,
    severity: input.severity,
    gps: gpsPayload(input),
  });
}

export async function enqueueClockOut(
  input: EnqueueClockOutInput,
): Promise<OutboxRow> {
  return insertEvent(input.clientEventId, 'CLOCK_OUT', input.deviceTime, {
    attendanceId: input.attendanceId,
    method: 'MOBILE_GPS',
    gps: gpsPayload(input),
  });
}

export async function enqueueLocationPing(
  input: EnqueueLocationPingInput,
): Promise<OutboxRow> {
  return insertEvent(input.clientEventId, 'LOCATION_PING', input.deviceTime, {
    siteId: input.siteId,
    attendanceId: input.attendanceId,
    gps: gpsPayload(input),
  });
}

export async function listOutbox(): Promise<OutboxRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<SqlRow>(
    'SELECT * FROM sync_outbox ORDER BY id DESC',
  );
  return rows.map(mapRow);
}

/**
 * Rows still waiting for the office. Server-REJECTED rows are deliberately
 * NOT counted: they will not become valid by retrying, and counting them made
 * the home pill/badge claim work was still pending forever.
 */
export async function countPending(): Promise<number> {
  const db = await getDb();
  const ownerId = await currentOwnerId();
  const row = await db.getFirstAsync<{ c: number }>(
    `SELECT COUNT(*) as c FROM sync_outbox
     WHERE status IN ('PENDING', 'SYNCING')
       AND (owner_id = ? OR owner_id IS NULL)`,
    [ownerId],
  );
  return row?.c ?? 0;
}

/**
 * Rows this device may push under the current login.
 *
 * Review 2026-11-25 (HIGH):
 *  - SYNCING included: a row left SYNCING by a kill mid-apply was stranded
 *    forever. The server dedupes by clientEventId, so re-sending is safe.
 *  - owner_id filter: another guard's queued events must never be pushed
 *    under this guard's token (CLOCK_IN is attributed to the caller).
 *    NULL owners are pre-migration rows and are claimed once, on send.
 *
 * Guard auto-sync fix (2026-12-28): REJECTED rows are excluded. They used to
 * be retried on every automatic flush (e.g. the 15-minute LOCATION_PING after
 * the server closed the attendance), so the phone re-sent them forever and the
 * guard saw an unexplained rejection banner without touching anything. A
 * rejected row stays visible in Sync history with the office's reason; it is
 * never resent automatically.
 */
export async function listSyncable(): Promise<OutboxRow[]> {
  const db = await getDb();
  const ownerId = await currentOwnerId();
  const rows = await db.getAllAsync<SqlRow>(
    `SELECT * FROM sync_outbox
     WHERE status IN ('PENDING', 'SYNCING')
       AND (owner_id = ? OR owner_id IS NULL)
     ORDER BY id ASC`,
    [ownerId],
  );
  return rows.map(mapRow);
}

/** Remove rejected history rows so the guard can clear stale failures. */
export async function discardRejected(): Promise<void> {
  const db = await getDb();
  const ownerId = await currentOwnerId();
  await db.runAsync(
    `DELETE FROM sync_outbox
     WHERE status = 'REJECTED'
       AND (owner_id = ? OR owner_id IS NULL)`,
    [ownerId],
  );
}

export async function markSyncing(ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  const now = new Date().toISOString();
  const placeholders = ids.map(() => '?').join(',');
  await db.runAsync(
    `UPDATE sync_outbox
     SET status = 'SYNCING',
         owner_id = COALESCE(owner_id, ?),
         updated_at = ?
     WHERE id IN (${placeholders})`,
    [await currentOwnerId(), now, ...ids],
  );
}

/**
 * Review 2026-11-25 (HIGH): a re-press of "Clock in" minted a fresh
 * clientEventId, so the UNIQUE dedupe never saw it as a duplicate and the
 * guard got two clock-ins. An in-flight CLOCK_IN for the same site blocks a
 * second enqueue.
 */
export async function findPendingClockIn(
  siteId: string,
  shiftId?: string,
): Promise<OutboxRow | null> {
  const db = await getDb();
  const ownerId = await currentOwnerId();
  const rows = await db.getAllAsync<SqlRow>(
    `SELECT * FROM sync_outbox
     WHERE event_type = 'CLOCK_IN'
       AND status IN ('PENDING', 'SYNCING')
       AND (owner_id = ? OR owner_id IS NULL)
     ORDER BY id DESC`,
    [ownerId],
  );
  for (const row of rows) {
    try {
      const payload = JSON.parse(row.payload_json) as {
        siteId?: string;
        shiftId?: string | null;
      };
      if (payload.siteId !== siteId) continue;
      if (shiftId && payload.shiftId && payload.shiftId !== shiftId) continue;
      return mapRow(row);
    } catch {
      // Unparsable legacy payload — ignore and keep looking.
    }
  }
  return null;
}

export async function applySyncResult(
  clientEventId: string,
  status: Extract<OutboxStatus, 'ACCEPTED' | 'DUPLICATE' | 'REJECTED'>,
  serverId?: string,
  message?: string,
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE sync_outbox
     SET status = ?, server_id = COALESCE(?, server_id), server_message = ?, updated_at = ?
     WHERE client_event_id = ?`,
    [status, serverId ?? null, message ?? null, now, clientEventId],
  );
}

export async function revertSyncingToPending(): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE sync_outbox SET status = 'PENDING', updated_at = ? WHERE status = 'SYNCING'`,
    [now],
  );
}
