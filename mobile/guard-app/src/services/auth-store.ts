import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'pssms.guard.accessToken';
const REFRESH_TOKEN_KEY = 'pssms.guard.refreshToken';
const USER_JSON_KEY = 'pssms.guard.user';

export type GuardUser = {
  id: string;
  email: string;
  fullName: string;
  organizationId: string;
  roles: string[];
  mustChangePassword?: boolean;
};

export async function getAccessToken(): Promise<string | null> {
  return SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
}

export async function getRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

/** Replace the token pair without touching the stored profile. */
export async function updateTokens(
  accessToken: string,
  refreshToken: string,
): Promise<void> {
  await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken);
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
}

const sessionListeners = new Set<() => void>();

/** Fired when the refresh token itself is rejected and the session is cleared. */
export function onSessionInvalid(listener: () => void): () => void {
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
}

export async function invalidateSession(): Promise<void> {
  await clearSession();
  sessionListeners.forEach((listener) => listener());
}

export async function setSession(params: {
  accessToken: string;
  refreshToken: string;
  user: GuardUser;
}): Promise<void> {
  await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, params.accessToken);
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, params.refreshToken);
  await SecureStore.setItemAsync(USER_JSON_KEY, JSON.stringify(params.user));
}

export async function getStoredUser(): Promise<GuardUser | null> {
  const raw = await SecureStore.getItemAsync(USER_JSON_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as GuardUser;
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  await SecureStore.deleteItemAsync(USER_JSON_KEY);
}

export async function updateStoredUser(user: GuardUser) {
  await SecureStore.setItemAsync(USER_JSON_KEY, JSON.stringify(user));
}
