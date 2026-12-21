BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE TABLE IF NOT EXISTS "operations"."site_relief_guards" (
  "organization_id" TEXT NOT NULL,
  "site_id" TEXT NOT NULL,
  "guard_id" TEXT NOT NULL,
  FOREIGN KEY ("site_id") REFERENCES "enterprise"."sites"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("guard_id") REFERENCES "workforce"."guard_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY ("organization_id", "site_id", "guard_id")
);

ALTER TABLE "operations"."site_relief_guards" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS org_isolation ON "operations"."site_relief_guards";
CREATE POLICY org_isolation ON "operations"."site_relief_guards"
    USING (organization_id = current_setting('app.organization_id', true)
        OR current_setting('app.rls_bypass', true) = 'on')
    WITH CHECK (organization_id = current_setting('app.organization_id', true)
        OR current_setting('app.rls_bypass', true) = 'on');
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pssms_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "operations"."site_relief_guards" TO pssms_app;
  END IF;
END $$;

COMMIT;
