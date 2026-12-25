-- Admin-issued password reset OTP. Plain codes are never stored.
-- Idempotent: prisma db push may already have created the table from schema.
CREATE TABLE IF NOT EXISTS "iam"."password_reset_otps" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_otps_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "password_reset_otps_user_id_expires_at_idx"
  ON "iam"."password_reset_otps"("user_id", "expires_at");
CREATE INDEX IF NOT EXISTS "password_reset_otps_organization_id_idx"
  ON "iam"."password_reset_otps"("organization_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'password_reset_otps_user_id_fkey'
  ) THEN
    ALTER TABLE "iam"."password_reset_otps"
      ADD CONSTRAINT "password_reset_otps_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "iam"."users"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pssms_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON iam.password_reset_otps TO pssms_app;
  END IF;
END $$;
