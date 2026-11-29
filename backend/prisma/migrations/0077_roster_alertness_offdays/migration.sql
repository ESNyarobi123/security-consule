-- Marekebisho 2026-11-29 — roster durations, alertness cadence, off days,
-- staff shift assignments, and geofenced inspections.
--
-- Idempotent: the deploy path runs `prisma db push` (which creates all of this
-- from schema.prisma) before these statements.
ALTER TABLE "operations"."shifts"
  ADD COLUMN IF NOT EXISTS "duration_hours" INTEGER,
  ADD COLUMN IF NOT EXISTS "alertness_frequency_minutes" INTEGER;

CREATE INDEX IF NOT EXISTS "shifts_organization_id_start_at_idx"
  ON "operations"."shifts"("organization_id", "start_at");

ALTER TABLE "attendance"."guard_attendances"
  ADD COLUMN IF NOT EXISTS "alertness_frequency_minutes" INTEGER;

-- Shift assignments: guards OR other staff (exactly one of the two set).
ALTER TABLE "operations"."shift_assignments"
  ALTER COLUMN "guard_id" DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS "employee_id" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "shift_assignments_shift_id_employee_id_key"
  ON "operations"."shift_assignments"("shift_id", "employee_id");
CREATE INDEX IF NOT EXISTS "shift_assignments_guard_id_idx"
  ON "operations"."shift_assignments"("guard_id");
CREATE INDEX IF NOT EXISTS "shift_assignments_employee_id_idx"
  ON "operations"."shift_assignments"("employee_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'shift_assignments_employee_id_fkey'
  ) THEN
    ALTER TABLE "operations"."shift_assignments"
      ADD CONSTRAINT "shift_assignments_employee_id_fkey"
      FOREIGN KEY ("employee_id") REFERENCES "workforce"."employees"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "operations"."guard_off_days" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "guard_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "note" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guard_off_days_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "guard_off_days_guard_id_date_key"
  ON "operations"."guard_off_days"("guard_id", "date");
CREATE INDEX IF NOT EXISTS "guard_off_days_organization_id_date_idx"
  ON "operations"."guard_off_days"("organization_id", "date");

-- Inspections (occurrence-book entries) record where the officer was.
ALTER TABLE "occurrence"."occurrence_entries"
  ADD COLUMN IF NOT EXISTS "latitude" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "longitude" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "distance_m" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "geofence" TEXT,
  ADD COLUMN IF NOT EXISTS "accuracy_m" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "gps_source" TEXT;
