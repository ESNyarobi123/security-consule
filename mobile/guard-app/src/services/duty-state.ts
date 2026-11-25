import AsyncStorage from '@react-native-async-storage/async-storage';
import { getStoredUser } from '@/services/auth-store';

const OPEN_ATTENDANCE_PREFIX = 'pssms.guard.openAttendanceId';

/**
 * Review 2026-11-25 (HIGH): the open-attendance marker is per guard.
 *
 * It used to be one global key, so on a shared phone guard B inherited guard
 * A's attendance id after A signed out, and B's CLOCK_OUT targeted A's
 * record (the server rejects it — the row is stuck and B cannot clock out).
 * Keying by user id fixes the bleed and also survives a token refresh, which
 * a wipe-on-logout would not.
 */
async function key(): Promise<string | null> {
  const user = await getStoredUser();
  return user ? `${OPEN_ATTENDANCE_PREFIX}.${user.id}` : null;
}

export async function setOpenAttendanceId(attendanceId: string): Promise<void> {
  const storageKey = await key();
  if (!storageKey) return;
  await AsyncStorage.setItem(storageKey, attendanceId);
}

export async function getOpenAttendanceId(): Promise<string | null> {
  const storageKey = await key();
  if (!storageKey) return null;
  return AsyncStorage.getItem(storageKey);
}

export async function clearOpenAttendanceId(): Promise<void> {
  const storageKey = await key();
  if (!storageKey) return;
  await AsyncStorage.removeItem(storageKey);
}
