-- Supervisor multi-site self clock-in/out (attendance board).
-- Supervisors/field officers visit several assigned sites and punch in/out at
-- each visit, separate from guard duty attendance.
CREATE TABLE IF NOT EXISTS "attendance"."supervisor_attendances" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "employee_id" TEXT,
    "site_id" TEXT NOT NULL,
    "clock_in_at" TIMESTAMP(3) NOT NULL,
    "clock_out_at" TIMESTAMP(3),
    "clock_in_latitude" DOUBLE PRECISION,
    "clock_in_longitude" DOUBLE PRECISION,
    "clock_in_distance_m" DOUBLE PRECISION,
    "clock_in_geofence" TEXT,
    "clock_in_accuracy_m" DOUBLE PRECISION,
    "clock_in_gps_source" TEXT,
    "clock_out_latitude" DOUBLE PRECISION,
    "clock_out_longitude" DOUBLE PRECISION,
    "clock_out_distance_m" DOUBLE PRECISION,
    "clock_out_geofence" TEXT,
    "clock_out_accuracy_m" DOUBLE PRECISION,
    "clock_out_gps_source" TEXT,
    "device_clock_in_at" TIMESTAMP(3),
    "device_clock_out_at" TIMESTAMP(3),
    "server_received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "client_event_id" TEXT,
    "clock_out_client_event_id" TEXT,
    "remarks" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "supervisor_attendances_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "supervisor_attendances_client_event_id_key"
    ON "attendance"."supervisor_attendances"("client_event_id");
CREATE UNIQUE INDEX IF NOT EXISTS "supervisor_attendances_clock_out_client_event_id_key"
    ON "attendance"."supervisor_attendances"("clock_out_client_event_id");
CREATE INDEX IF NOT EXISTS "supervisor_attendances_organization_id_site_id_clock_in_at_idx"
    ON "attendance"."supervisor_attendances"("organization_id", "site_id", "clock_in_at");
CREATE INDEX IF NOT EXISTS "supervisor_attendances_organization_id_user_id_clock_in_at_idx"
    ON "attendance"."supervisor_attendances"("organization_id", "user_id", "clock_in_at");

-- Tenant isolation (same policy as 0003_rls_core) + app role grants.
ALTER TABLE "attendance"."supervisor_attendances" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS org_isolation ON "attendance"."supervisor_attendances";
CREATE POLICY org_isolation ON "attendance"."supervisor_attendances"
    USING (organization_id = current_setting('app.organization_id', true)
        OR current_setting('app.rls_bypass', true) = 'on')
    WITH CHECK (organization_id = current_setting('app.organization_id', true)
        OR current_setting('app.rls_bypass', true) = 'on');
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pssms_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "attendance"."supervisor_attendances" TO pssms_app;
  END IF;
END $$;
