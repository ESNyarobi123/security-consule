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
  getSupervisorScope,
  type SupervisorBranchScope,
  type SupervisorVisitSite,
} from '@/services/attendance';
import { getSelectedSiteId, setSelectedSiteId } from '@/services/sites';

type SiteDutyState = {
  ready: boolean;
  /** Every site on the supervisor's allowlist (server-scoped supervisor/me). */
  sites: SupervisorVisitSite[];
  /** Sites granted directly to this supervisor (not via an ops branch). */
  dedicatedSites: SupervisorVisitSite[];
  /** Branches granted to this supervisor (overall branch supervision). */
  branchScope: SupervisorBranchScope[];
  site: SupervisorVisitSite | null;
  error: string | null;
  refresh: () => Promise<void>;
  selectSite: (id: string) => Promise<void>;
};

const SiteDutyContext = createContext<SiteDutyState | null>(null);

export function SiteDutyProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [sites, setSites] = useState<SupervisorVisitSite[]>([]);
  const [branchScope, setBranchScope] = useState<SupervisorBranchScope[]>([]);
  const [site, setSite] = useState<SupervisorVisitSite | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const scope = await getSupervisorScope();
      const list = scope.sites;
      setSites(list);
      setBranchScope(scope.branchScope);
      const saved = await getSelectedSiteId();
      const dedicated = list.filter((s) => s.dedicated);
      // Prefer a saved site, then a directly-assigned site, then any allowed
      // site (overall branch supervisors have branch-expanded sites only).
      const next =
        list.find((s) => s.id === saved) ??
        dedicated[0] ??
        list[0] ??
        null;
      setSite(next);
      if (next && next.id !== saved) {
        await setSelectedSiteId(next.id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load sites');
    }
  }, []);

  const selectSite = useCallback(async (id: string) => {
    const match = sites.find((s) => s.id === id);
    if (!match) return;
    setSite(match);
    await setSelectedSiteId(id);
  }, [sites]);

  useEffect(() => {
    void (async () => {
      await refresh();
      setReady(true);
    })();
  }, [refresh]);

  const dedicatedSites = useMemo(
    () => sites.filter((s) => s.dedicated),
    [sites],
  );

  const value = useMemo(
    () => ({
      ready,
      sites,
      dedicatedSites,
      branchScope,
      site,
      error,
      refresh,
      selectSite,
    }),
    [ready, sites, dedicatedSites, branchScope, site, error, refresh, selectSite],
  );

  return (
    <SiteDutyContext.Provider value={value}>{children}</SiteDutyContext.Provider>
  );
}

export function useSiteDuty(): SiteDutyState {
  const ctx = useContext(SiteDutyContext);
  if (!ctx) throw new Error('useSiteDuty must be used within SiteDutyProvider');
  return ctx;
}
