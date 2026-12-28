import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiRequest } from '@/services/api';
import { getStoredUser } from '@/services/auth-store';

/**
 * v3 — duty is stored per signed-in guard. Older keys kept the demo
 * Warehouse A assignment on the phone after that site was deleted, and a
 * shared handset could show the previous guard's post.
 */
const DUTY_CACHE_PREFIX = 'pssms.guard.duty.v3.';
const LEGACY_DUTY_KEYS = [
  'pssms.guard.duty',
  'pssms.guard.duty.v2',
  'pssms.guard.site.SITE-WAREHOUSE-A',
];

export type GuardDutySite = {
  id: string;
  code: string;
  name: string;
  // LINDO — the app evaluates the fence locally before submitting a punch.
  latitude?: number | null;
  longitude?: number | null;
  geofenceRadiusM?: number;
};

export type GuardDutyPost = {
  id: string;
  code: string;
  name: string;
};

export type GuardDutyShift = {
  id: string;
  name: string;
  startAt: string;
  endAt: string;
  status: string;
  supervisorId?: string | null;
  supervisorName?: string | null;
};

export type GuardDuty = {
  guardId: string;
  employeeNumber: string;
  fullName?: string | null;
  site?: GuardDutySite | null;
  post?: GuardDutyPost | null;
  shift?: GuardDutyShift | null;
  deploymentId?: string | null;
  note: string;
};

async function dutyCacheKey(): Promise<string | null> {
  const user = await getStoredUser();
  return user?.id ? `${DUTY_CACHE_PREFIX}${user.id}` : null;
}

function isPatrolCacheKey(key: string): boolean {
  return (
    key.startsWith('pssms.guard.patrol-routes.') ||
    key.startsWith('pssms.guard.checkpoints.')
  );
}

/**
 * Drop demo leftovers. Pass a site id to also drop patrol copies that
 * belong to any other site. Pass `null` to wipe every patrol cache
 * (login or logout). Omit the argument to leave patrol copies alone.
 */
export async function purgeStaleGuardCaches(
  keepSiteId?: string | null,
): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const currentDutyKey = await dutyCacheKey();
  const drop = keys.filter((key) => {
    if (LEGACY_DUTY_KEYS.includes(key)) return true;
    if (key.startsWith('pssms.guard.duty') && key !== currentDutyKey) {
      return true;
    }
    if (keepSiteId === undefined || !isPatrolCacheKey(key)) return false;
    if (!keepSiteId) return true;
    return (
      key !== `pssms.guard.patrol-routes.${keepSiteId}` &&
      key !== `pssms.guard.checkpoints.${keepSiteId}`
    );
  });
  if (drop.length > 0) await AsyncStorage.multiRemove(drop);
}

export async function clearGuardFieldCaches(): Promise<void> {
  await purgeStaleGuardCaches(null);
  const keys = await AsyncStorage.getAllKeys();
  const dutyKeys = keys.filter((key) => key.startsWith('pssms.guard.duty'));
  if (dutyKeys.length > 0) await AsyncStorage.multiRemove(dutyKeys);
}

export async function getCachedDuty(): Promise<GuardDuty | null> {
  const key = await dutyCacheKey();
  if (!key) return null;
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as GuardDuty;
  } catch {
    return null;
  }
}

export async function getMyDuty(_forceRefresh = false): Promise<GuardDuty> {
  await purgeStaleGuardCaches();
  try {
    const duty = await apiRequest<GuardDuty>('/attendance/me/duty');
    const key = await dutyCacheKey();
    if (key) await AsyncStorage.setItem(key, JSON.stringify(duty));
    await purgeStaleGuardCaches(duty.site?.id ?? null);
    return duty;
  } catch (err) {
    // Offline / server unreachable — fall back to this guard's last duty.
    const cached = await getCachedDuty();
    if (cached?.guardId) {
      await purgeStaleGuardCaches(cached.site?.id ?? null);
      return cached;
    }
    throw err;
  }
}
