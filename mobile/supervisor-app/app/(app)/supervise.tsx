import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSiteDuty } from '@/hooks/useSiteDuty';
import { guardNameMap, listGuards } from '@/services/guards';
import { siteLabel } from '@/services/sites';
import { listDeployments, type Deployment } from '@/services/operations';
import { listLiveLocations, type LiveLocation } from '@/services/attendance';
import { colors } from '@/ui/theme';
import { Banner, Card, Empty, IconBadge, Section, StatusPill } from '@/ui/ui';

/** LINDO — how often the on-post list refreshes while the screen is open. */
const POLL_MS = 30_000;

type Row = {
  deployment: Deployment;
  live: LiveLocation | null;
  site: string;
};

/** Guard-facing label for the geofence outcome. */
function fenceLabel(live: LiveLocation | null): string {
  if (!live) return 'Not clocked in';
  if (live.stale) return 'No signal';
  switch (live.geofence) {
    case 'INSIDE':
      return 'Inside lindo';
    case 'OUTSIDE':
      return 'Outside lindo';
    default:
      return 'Unknown';
  }
}

function lastSeenCopy(live: LiveLocation | null): string | null {
  if (!live?.lastSeenAt) return null;
  const at = new Date(live.lastSeenAt);
  if (Number.isNaN(at.getTime())) return null;
  const mins = Math.max(0, Math.round((Date.now() - at.getTime()) / 60_000));
  const when =
    mins < 1 ? 'just now' : mins < 60 ? `${mins} min ago` : `${Math.round(mins / 60)} h ago`;
  const distance =
    live.distanceM != null ? ` · ${Math.round(live.distanceM)} m from post` : '';
  const source = live.gpsSource && live.gpsSource !== 'live' ? ` · GPS ${live.gpsSource}` : '';
  return `Last seen ${when}${distance}${source}`;
}

export default function SuperviseScreen() {
  const { sites } = useSiteDuty();
  const [rows, setRows] = useState<Row[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [polling, setPolling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadRef = useRef<() => Promise<void>>(async () => {});
  const busyRef = useRef(false);

  const load = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      // No siteId — deployments and live positions cover every assigned site.
      const [deployments, guards, live] = await Promise.all([
        listDeployments(),
        listGuards().catch(() => []),
        listLiveLocations().catch(() => []),
      ]);
      // Live positions are open attendance rows — match the deployment's site.
      const liveByKey = new Map(
        live.map((l) => [`${l.guardId}:${l.siteId}`, l]),
      );
      setRows(
        deployments
          .filter((d) => d.status === 'ACTIVE')
          .map((deployment) => ({
            deployment,
            live:
              liveByKey.get(`${deployment.guardId}:${deployment.siteId}`) ??
              null,
            site: siteLabel(
              sites.find((s) => s.id === deployment.siteId),
              deployment.siteId,
            ),
          })),
      );
      setNames(guardNameMap(guards));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load deployments');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [sites]);

  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void load();
      const timer = setInterval(() => {
        setPolling(true);
        void loadRef.current().finally(() => setPolling(false));
      }, POLL_MS);
      return () => clearInterval(timer);
    }, [load]),
  );

  const outside = rows.filter(
    (r) => r.live?.geofence === 'OUTSIDE' && !r.live.stale,
  ).length;

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 28 }}
      data={[...rows].sort((a, b) => a.site.localeCompare(b.site))}
      keyExtractor={(item) => item.deployment.id}
      refreshControl={
        <RefreshControl refreshing={busy} onRefresh={() => void load()} tintColor={colors.navy} />
      }
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          <Banner
            icon="people-outline"
            text="Guards with an active deployment at any of your sites, with their last known position. Refreshes every 30 seconds."
          />
          {outside > 0 ? (
            <Banner
              tone="warn"
              icon="navigate-outline"
              text={`${outside} guard${outside === 1 ? '' : 's'} outside the lindo right now.`}
            />
          ) : null}
          {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}
          <Section title="On post" icon="shield-checkmark-outline" />
          {(busy || polling) && rows.length === 0 ? (
            <ActivityIndicator color={colors.navy} />
          ) : null}
        </View>
      }
      ListEmptyComponent={
        busy ? null : (
          <Card>
            <Empty icon="people-outline" title="No active deployment at your sites" />
          </Card>
        )
      }
      renderItem={({ item }) => {
        const { deployment, live } = item;
        const seen = lastSeenCopy(live);
        return (
          <Card>
            <Text style={{ color: colors.accentInk, fontSize: 12, fontWeight: '700' }}>
              {item.site}
              {deployment.postCode || deployment.postName
                ? ` · Post ${deployment.postCode ?? ''}${deployment.postName ? ` (${deployment.postName})` : ''}`
                : ''}
            </Text>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <IconBadge name="person-outline" />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>
                  {names[deployment.guardId] ?? 'Guard'}
                </Text>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  <StatusPill value={deployment.status} />
                  <StatusPill value={fenceLabel(live)} />
                </View>
                <Text style={{ color: colors.muted, fontSize: 13 }}>
                  {seen ?? `Deployed from ${new Date(deployment.startDate).toLocaleDateString()}`}
                </Text>
              </View>
            </View>
          </Card>
        );
      }}
    />
  );
}
