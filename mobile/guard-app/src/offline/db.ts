import * as SQLite from 'expo-sqlite';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sync_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  device_time TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  server_id TEXT,
  server_message TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sync_outbox_status ON sync_outbox(status);
`;

/**
 * Review 2026-11-25 (HIGH): rows are bound to the guard who created them.
 * Shared devices (one phone, two guards on different shifts) used to push the
 * previous guard's queued events under whoever was logged in — a CLOCK_IN is
 * attributed to the authenticated guard server-side, so that misattributed
 * real events. Idempotent: only adds the column once.
 */
async function migrateOwnerColumn(db: SQLite.SQLiteDatabase): Promise<void> {
  const cols = await db.getAllAsync<{ name: string }>(
    'PRAGMA table_info(sync_outbox)',
  );
  if (!cols.some((c) => c.name === 'owner_id')) {
    await db.execAsync('ALTER TABLE sync_outbox ADD COLUMN owner_id TEXT');
  }
  await db.execAsync(
    'CREATE INDEX IF NOT EXISTS idx_sync_outbox_owner ON sync_outbox(owner_id, status)',
  );
}

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('pssms_guard.db');
      await db.execAsync(SCHEMA);
      await migrateOwnerColumn(db);
      return db;
    })();
  }
  return dbPromise;
}

/** Reset connection (tests / hot reload). */
export function resetDbConnection(): void {
  dbPromise = null;
}
