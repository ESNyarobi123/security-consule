-- Guard duty posts within a geofenced site (distinct from access-point gates).
-- Idempotent: safe if prisma db push already created the table/column.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS "enterprise"."site_posts" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "site_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "site_posts_pkey" PRIMARY KEY ("id")
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'site_posts_site_id_fkey'
  ) THEN
    ALTER TABLE "enterprise"."site_posts"
      ADD CONSTRAINT "site_posts_site_id_fkey"
      FOREIGN KEY ("site_id") REFERENCES "enterprise"."sites"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "site_posts_organization_id_site_id_code_key"
    ON "enterprise"."site_posts"("organization_id", "site_id", "code");
CREATE INDEX IF NOT EXISTS "site_posts_organization_id_site_id_idx"
    ON "enterprise"."site_posts"("organization_id", "site_id");

ALTER TABLE "enterprise"."site_posts" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS org_isolation ON "enterprise"."site_posts";
CREATE POLICY org_isolation ON "enterprise"."site_posts"
    USING (organization_id = current_setting('app.organization_id', true)
        OR current_setting('app.rls_bypass', true) = 'on')
    WITH CHECK (organization_id = current_setting('app.organization_id', true)
        OR current_setting('app.rls_bypass', true) = 'on');

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pssms_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "enterprise"."site_posts" TO pssms_app;
  END IF;
END $$;

ALTER TABLE "operations"."guard_deployments"
  ADD COLUMN IF NOT EXISTS "post_id" TEXT;
CREATE INDEX IF NOT EXISTS "guard_deployments_post_id_idx"
  ON "operations"."guard_deployments"("post_id");

COMMIT;
