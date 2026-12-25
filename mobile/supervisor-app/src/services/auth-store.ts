import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'pssms.supervisor.accessToken';
const REFRESH_TOKEN_KEY = 'pssms.supervisor.refreshToken';
const USER_JSON_KEY = 'pssms.supervisor.user';

export type SupervisorUser = {
  id: string;
  email: string;
  fullName: string;
  organizationId: string;
  roles: string[];
  allowedSiteIds: string[];
  mustChangePassword?: boolean;
};

export async function getAccessToken(): Promise<string | null> {
  return SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
}

export async function getRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

export async function updateTokens(
  accessToken: string,
  refreshToken: string,
): Promise<void> {
  await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken);
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
}

const sessionListeners = new Set<() => void>();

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
  user: SupervisorUser;
}): Promise<void> {
  await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, params.accessToken);
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, params.refreshToken);
  await SecureStore.setItemAsync(USER_JSON_KEY, JSON.stringify(params.user));
}

export async function getStoredUser(): Promise<SupervisorUser | null> {
  const raw = await SecureStore.getItemAsync(USER_JSON_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SupervisorUser;
    return {
      ...parsed,
      allowedSiteIds: Array.isArray(parsed.allowedSiteIds)
        ? parsed.allowedSiteIds
        : [],
    };
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  await SecureStore.deleteItemAsync(USER_JSON_KEY);
}

export async function updateStoredUser(user: SupervisorUser) {
  await SecureStore.setItemAsync(USER_JSON_KEY, JSON.stringify(user));
}
