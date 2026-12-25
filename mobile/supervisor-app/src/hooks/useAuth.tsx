import { AppState } from 'react-native';
import { apiRequest } from '@/services/api';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  getAccessToken,
  updateStoredUser,
  getStoredUser,
  onSessionInvalid,
  type SupervisorUser,
} from '@/services/auth-store';
import {
  isSupervisorAppUser,
  login as loginApi,
  logout as logoutApi,
} from '@/services/auth';

type AuthState = {
  ready: boolean;
  user: SupervisorUser | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<SupervisorUser | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    const [t, u] = await Promise.all([getAccessToken(), getStoredUser()]);
    if (t && u && !isSupervisorAppUser(u.roles)) {
      await logoutApi();
      setToken(null);
      setUser(null);
      return;
    }
    setToken(t);
    setUser(u);
  }, []);

  useEffect(() => {
    void (async () => {
      await refreshSession();
      setReady(true);
    })();
  }, [refreshSession]);

  useEffect(() => {
    return onSessionInvalid(() => {
      setToken(null);
      setUser(null);
    });
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const u = await loginApi(email, password);
    const t = await getAccessToken();
    setUser(u);
    setToken(t);
  }, []);

  const logout = useCallback(async () => {
    await logoutApi();
    setUser(null);
    setToken(null);
  }, []);

  useEffect(() => {
    if (!user || !token) return;
    let disposed = false;
    let pending = false;
    async function sync() {
      if (!user || pending || AppState.currentState !== 'active') return;
      pending = true;
      try {
        const profile = await apiRequest<SupervisorUser>('/auth/me');
        const current = await getAccessToken();
        if (!current || disposed || profile.id !== user.id) return;
        if (!isSupervisorAppUser(profile.roles)) {
          await logout();
          return;
        }
        const next = {
          id: profile.id, fullName: profile.fullName, email: profile.email,
          organizationId: profile.organizationId, roles: profile.roles,
          allowedSiteIds: profile.allowedSiteIds ?? [],
          mustChangePassword: profile.mustChangePassword === true,
        };
        if (JSON.stringify(next) !== JSON.stringify(user)) {
          await updateStoredUser(next);
          if (!disposed) setUser(next);
        }
        if (!disposed) setToken(current);
      } catch {
        // Keep the offline profile. The API layer handles revoked sessions.
      } finally {
        pending = false;
      }
    }
    void sync();
    const timer = setInterval(sync, 30000);
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') void sync();
    });
    return () => {
      disposed = true;
      clearInterval(timer);
      sub.remove();
    };
  }, [user, token, logout]);

  const value = useMemo(
    () => ({ ready, user, token, login, logout, refreshSession }),
    [ready, user, token, login, logout, refreshSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
