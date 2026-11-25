-- Review 2026-11-25 (HIGH): server-side refresh sessions.
--
-- Refresh tokens stop being stateless: each is hashed (SHA-256) and stored so
-- it can be ROTATED on every refresh, REVOKED on logout / password change,
-- and reuse of an already-rotated token revokes the whole session family.
-- Raw tokens never touch the database.
--
-- Idempotent: on the deploy path `prisma db push` (run before migrations)
-- creates this table from schema.prisma; these statements are a no-op there.
CREATE TABLE IF NOT EXISTS "iam"."refresh_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "family_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "revoked_reason" TEXT,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_sessions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "refresh_sessions_token_hash_key" ON "iam"."refresh_sessions"("token_hash");
CREATE INDEX IF NOT EXISTS "refresh_sessions_user_id_idx" ON "iam"."refresh_sessions"("user_id");
CREATE INDEX IF NOT EXISTS "refresh_sessions_family_id_idx" ON "iam"."refresh_sessions"("family_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'refresh_sessions_user_id_fkey'
  ) THEN
    ALTER TABLE "iam"."refresh_sessions"
      ADD CONSTRAINT "refresh_sessions_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "iam"."users"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
