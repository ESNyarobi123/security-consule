/**
 * Last-resort coordinates when live GPS and a recent cached fix both fail.
 * Prefer `getFieldGps()` — never present this as live truth in UI.
 */
export const FALLBACK_GPS = {
  latitude: -6.7924,
  longitude: 39.2083,
} as const;

/**
 * Dev-only login prefill for seeded demo users. Release builds ship EMPTY
 * fields: Metro folds `__DEV__` to false and dead-code-eliminates the
 * literals, so no credential reaches the shipped bundle.
 */
export const DEFAULT_LOGIN = __DEV__
  ? ({ email: 'guard1@highlink.co.tz', password: 'ChangeMe123!' } as const)
  : ({ email: '', password: '' } as const);

/**
 * Device clock is for offline sync audit only.
 * Payroll uses server-verified hours — never show deviceTime as pay truth.
 */
export const DEVICE_TIME_DISCLAIMER =
  'deviceTime is recorded for sync audit only. Payroll uses server-verified hours.';

/** GPS on field events is audit metadata — not pay/geofence payroll truth. */
export const GPS_DISCLAIMER =
  'Live GPS preferred; a recent cached fix or last-resort fallback is used only if live GPS fails. Audit only.';

export function getApiBase(): string {
  const base = process.env.EXPO_PUBLIC_API_BASE;
  if (base && base.length > 0) return base.replace(/\/$/, '');
  return 'https://api.hisgc.co.tz/api/v1';
}
