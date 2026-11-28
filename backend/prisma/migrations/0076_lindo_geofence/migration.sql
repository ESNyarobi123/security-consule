-- LINDO — geofencing for guards.
--
-- 1) Per-site protected area: a radius (metres) around the site point.
-- 2) Structured geofence outcome at clock-in / clock-out / alertness confirm:
--    INSIDE | OUTSIDE | UNKNOWN, distance to the site centre, GPS accuracy and
--    the fix source (live | cached | fallback_demo) — a non-live fix is never
--    reported as a verified "inside".
-- 3) guard_location_pings: periodic on-duty pings pushed through /field/sync.
--
-- Idempotent: on the deploy path `prisma db push` (which runs before the SQL
-- migrations) already creates all of this from schema.prisma.
ALTER TABLE "enterprise"."sites"
  ADD COLUMN IF NOT EXISTS "geofence_radius_m" INTEGER NOT NULL DEFAULT 100;

ALTER TABLE "attendance"."guard_attendances"
  ADD COLUMN IF NOT EXISTS "clock_in_distance_m" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "clock_in_geofence" TEXT,
  ADD COLUMN IF NOT EXISTS "clock_in_accuracy_m" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "clock_in_gps_source" TEXT,
  ADD COLUMN IF NOT EXISTS "clock_out_distance_m" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "clock_out_geofence" TEXT,
  ADD COLUMN IF NOT EXISTS "clock_out_accuracy_m" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "clock_out_gps_source" TEXT;

ALTER TABLE "attendance"."alertness_checks"
  ADD COLUMN IF NOT EXISTS "distance_m" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "geofence" TEXT,
  ADD COLUMN IF NOT EXISTS "accuracy_m" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "gps_source" TEXT;

CREATE TABLE IF NOT EXISTS "attendance"."guard_location_pings" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "guard_id" TEXT NOT NULL,
    "attendance_id" TEXT,
    "site_id" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "accuracy_m" DOUBLE PRECISION,
    "distance_m" DOUBLE PRECISION,
    "geofence" TEXT NOT NULL,
    "gps_source" TEXT NOT NULL,
    "device_time" TIMESTAMP(3) NOT NULL,
    "server_received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "client_event_id" TEXT NOT NULL,

    CONSTRAINT "guard_location_pings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "guard_location_pings_client_event_id_key"
  ON "attendance"."guard_location_pings"("client_event_id");
CREATE INDEX IF NOT EXISTS "guard_location_pings_organization_id_guard_id_server_received_at_idx"
  ON "attendance"."guard_location_pings"("organization_id", "guard_id", "server_received_at");
CREATE INDEX IF NOT EXISTS "guard_location_pings_attendance_id_idx"
  ON "attendance"."guard_location_pings"("attendance_id");
CREATE INDEX IF NOT EXISTS "guard_location_pings_site_id_server_received_at_idx"
  ON "attendance"."guard_location_pings"("site_id", "server_received_at");
