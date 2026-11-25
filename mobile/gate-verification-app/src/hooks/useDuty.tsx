import AsyncStorage from '@react-native-async-storage/async-storage';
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
  DEMO_SITE_CODE,
  GATE_SELECTION_KEY,
  SITE_SELECTION_KEY,
} from '@/constants/config';
import {
  listActiveSites,
  listGatesForSite,
  type GateSummary,
  type SiteSummary,
} from '@/services/sites';

type DutyState = {
  ready: boolean;
  sites: SiteSummary[];
  site: SiteSummary | null;
  gates: GateSummary[];
  selectedGate: GateSummary | null;
  error: string | null;
  selectSite: (site: SiteSummary) => Promise<void>;
  selectGate: (gate: GateSummary) => Promise<void>;
  refresh: () => Promise<void>;
};

const DutyContext = createContext<DutyState | null>(null);

export function DutyProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [sites, setSites] = useState<SiteSummary[]>([]);
  const [site, setSite] = useState<SiteSummary | null>(null);
  const [gates, setGates] = useState<GateSummary[]>([]);
  const [selectedGate, setSelectedGate] = useState<GateSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const applySite = useCallback(async (resolved: SiteSummary) => {
    setSite(resolved);
    await AsyncStorage.setItem(SITE_SELECTION_KEY, resolved.code);
    const all = await listGatesForSite(resolved.id);
    const list = all.filter((gate) => gate.siteId === resolved.id);
    setGates(list);
    const savedCode = await AsyncStorage.getItem(GATE_SELECTION_KEY);
    const match =
      (savedCode ? list.find((gate) => gate.code === savedCode) : null) ??
      list[0] ??
      null;
    setSelectedGate(match);
  }, []);

  const refresh = useCallback(async () => {
    setReady(false);
    setError(null);
    try {
      const available = await listActiveSites();
      setSites(available);
      const savedCode = await AsyncStorage.getItem(SITE_SELECTION_KEY);
      const resolved =
        (savedCode
          ? available.find((row) => row.code === savedCode)
          : null) ??
        available.find((row) => row.code === DEMO_SITE_CODE) ??
        available[0] ??
        null;
      if (!resolved) {
        setSite(null);
        setGates([]);
        setSelectedGate(null);
        setError(
          'No site is assigned to this login. Ask Branch Ops to grant one.',
        );
        return;
      }
      await applySite(resolved);
    } catch (e) {
      setGates([]);
      setSelectedGate(null);
      setError(e instanceof Error ? e.message : 'Failed to load site/gates');
    } finally {
      setReady(true);
    }
  }, [applySite]);

  useEffect(() => {
    void (async () => {
      await refresh();
      setReady(true);
    })();
  }, [refresh]);

  const selectSite = useCallback(
    async (next: SiteSummary) => {
      setError(null);
      try {
        await applySite(next);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load gates');
      }
    },
    [applySite],
  );

  const selectGate = useCallback(async (gate: GateSummary) => {
    setSelectedGate(gate);
    try { await AsyncStorage.setItem(GATE_SELECTION_KEY, gate.code); }
    catch { setError('Gate selected for this session. Your preference could not be saved.'); }
  }, []);

  const value = useMemo(
    () => ({
      ready,
      sites,
      site,
      gates,
      selectedGate,
      error,
      selectSite,
      selectGate,
      refresh,
    }),
    [ready, sites, site, gates, selectedGate, error, selectSite, selectGate, refresh],
  );

  return <DutyContext.Provider value={value}>{children}</DutyContext.Provider>;
}

export function useDuty(): DutyState {
  const ctx = useContext(DutyContext);
  if (!ctx) throw new Error('useDuty must be used within DutyProvider');
  return ctx;
}
