/**
 * Boot-time guard against forgeable tokens: a missing or default JWT_SECRET
 * lets anyone mint HS256 tokens with arbitrary roles/permissions
 * (system review 2026-11-25, finding C1).
 *
 * Called from every app bootstrap that signs or verifies local JWTs
 * (core-api, reporting-service). Test runs are exempt (NODE_ENV=test),
 * where fixtures boot without a configured secret.
 */

const KNOWN_DEFAULT_SECRETS = new Set([
  'change_me_long_random_string',
  'CHANGE_ME_64_char_random_hex',
]);

const MIN_SECRET_LENGTH = 32;

export function assertStrongJwtSecret(env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV === 'test') return;

  const secret = env.JWT_SECRET;

  if (!secret || secret.trim().length === 0) {
    throw new Error(
      'JWT_SECRET is not set. Generate one with `openssl rand -hex 32` ' +
        'and set it in the environment before booting.',
    );
  }

  if (KNOWN_DEFAULT_SECRETS.has(secret)) {
    throw new Error(
      'JWT_SECRET is set to a publicly-known default value. Tokens signed ' +
        'with it are forgeable (including SUPER_ADMIN). Generate a unique ' +
        'secret with `openssl rand -hex 32`; if the default was ever used ' +
        'in production, rotate every user session and password immediately.',
    );
  }

  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET must be at least ${MIN_SECRET_LENGTH} characters ` +
        `(got ${secret.length}). Generate one with \`openssl rand -hex 32\`.`,
    );
  }
}
