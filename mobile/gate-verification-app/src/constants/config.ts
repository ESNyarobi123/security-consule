/** Default duty site for v1 demos (must match seed `SITE-WAREHOUSE-A`). */
export const DEMO_SITE_CODE = 'SITE-WAREHOUSE-A';

/** Demo gate codes on SITE-WAREHOUSE-A. */
export const DEMO_GATE_CODES = ['GATE-MAIN', 'GATE-VEHICLE'] as const;

/**
 * Dev-only login prefill for seeded demo users. Release builds ship EMPTY
 * fields: Metro folds `__DEV__` to false and dead-code-eliminates the
 * literals, so no credential reaches the shipped bundle.
 */
export const DEFAULT_LOGIN = __DEV__
  ? ({ email: 'gate1@highlink.co.tz', password: 'ChangeMe123!' } as const)
  : ({ email: '', password: '' } as const);

export const SITE_SELECTION_KEY = 'pssms.gate.selectedSiteCode';
export const GATE_SELECTION_KEY = 'pssms.gate.selectedGateCode';

export function getApiBase(): string {
  const base = process.env.EXPO_PUBLIC_API_BASE;
  if (base && base.length > 0) return base.replace(/\/$/, '');
  return 'https://api.hisgc.co.tz/api/v1';
}
