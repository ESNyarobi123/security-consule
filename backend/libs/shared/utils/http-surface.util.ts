/**
 * Review 2026-11-25 (HIGH): HTTP surface hardening helpers shared by the
 * bootstraps. Both used to reflect ANY origin (with credentials) and serve
 * Swagger publicly in production.
 */

/** First-party portals on the production domain set (see infra Caddyfile). */
const PROD_PORTAL_ORIGINS = [
  'https://web.hisgc.co.tz',
  'https://customer.hisgc.co.tz',
  'https://executive.hisgc.co.tz',
  'https://supplier.hisgc.co.tz',
  'https://recruitment.hisgc.co.tz',
  'https://visitor.hisgc.co.tz',
  'https://parking.hisgc.co.tz',
];

/**
 * CORS origin policy: explicit `CORS_ORIGINS` (comma-separated) wins; in
 * production it otherwise falls back to the first-party portal list; in
 * dev/test any origin is reflected so local portals keep working.
 * Mobile apps do not enforce CORS (native fetch), so this only affects
 * browsers.
 */
export function resolveCorsOrigin(
  env: NodeJS.ProcessEnv = process.env,
): true | string[] {
  const configured = (env.CORS_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (configured.length > 0) return configured;
  if (env.NODE_ENV === 'production') return [...PROD_PORTAL_ORIGINS];
  return true;
}

/** Swagger is dev-only unless explicitly enabled with SWAGGER_ENABLED=true. */
export function swaggerEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV !== 'production' || env.SWAGGER_ENABLED === 'true';
}
