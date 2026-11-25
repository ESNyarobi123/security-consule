import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useOnline } from '@/hooks/useOnline';
import { useSiteDuty } from '@/hooks/useSiteDuty';
import { guardNameMap, listGuards } from '@/services/guards';
import {
  listPatrolRoutes,
  listPatrolScans,
  markRouteMissed,
  type PatrolRoute,
  type PatrolScan,
} from '@/services/patrols';
import { colors } from '@/ui/theme';
import { Banner, Button, Card, Choice, Choices, Empty, Section, StatusPill } from '@/ui/ui';

export default function PatrolsScreen() {
  const online = useOnline();
  const { site } = useSiteDuty();
  const [routes, setRoutes] = useState<PatrolRoute[]>([]);
  const [scans, setScans] = useState<PatrolScan[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [board, setBoard] = useState<'routes' | 'scans'>('routes');
  const [busy, setBusy] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!site?.id) return;
    setBusy(true);
    setError(null);
    try {
      const [r, s, guards] = await Promise.all([
        listPatrolRoutes(site.id),
        listPatrolScans(site.id),
        listGuards().catch(() => []),
      ]);
      setRoutes(r);
      setScans(s.slice(0, 30));
      setNames(guardNameMap(guards));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load patrols');
    } finally {
      setBusy(false);
    }
  }, [site?.id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function onMissed(id: string) {
    if (!online) return;
    setActing(id);
    setError(null);
    try {
      await markRouteMissed(id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mark missed failed');
    } finally {
      setActing(null);
    }
  }

  const data: Array<
    | { kind: 'route'; item: PatrolRoute }
    | { kind: 'scan'; item: PatrolScan }
  > =
    board === 'routes'
      ? routes.map((item) => ({ kind: 'route', item }))
      : scans.map((item) => ({ kind: 'scan', item }));

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 28 }}
      data={data}
      keyExtractor={(row) => `${row.kind}-${row.item.id}`}
      refreshControl={
        <RefreshControl refreshing={busy} onRefresh={() => void load()} tintColor={colors.navy} />
      }
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          <Banner
            icon="map-outline"
            text="Today's route coverage and SLA. This phone does not show a map or scan a checkpoint."
          />
          {!online ? (
            <Banner tone="warn" icon="cloud-offline-outline" text="Offline — mark missed is closed." />
          ) : null}
          {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}
          <Section title="Patrol board" icon="walk-outline" />
          <Choices>
            <Choice
              label={`Routes ${routes.length}`}
              icon="git-branch-outline"
              active={board === 'routes'}
              onPress={() => setBoard('routes')}
            />
            <Choice
              label={`Scans ${scans.length}`}
              icon="qr-code-outline"
              active={board === 'scans'}
              onPress={() => setBoard('scans')}
            />
          </Choices>
          {busy && data.length === 0 ? <ActivityIndicator color={colors.navy} /> : null}
        </View>
      }
      ListEmptyComponent={
        busy ? null : (
          <Card>
            <Empty
              icon="walk-outline"
              title={board === 'routes' ? 'No routes for this site' : 'No scans yet today'}
            />
          </Card>
        )
      }
      renderItem={({ item: row }) => {
        if (row.kind === 'route') {
          const route = row.item;
          const late = route.slaStatus === 'LATE' || route.slaStatus === 'MISSED';
          return (
            <Card>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                <StatusPill value={route.coverageStatus ?? 'Not started'} />
                <StatusPill value={route.slaStatus ?? 'OK'} />
              </View>
              <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>
                {route.name}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 13 }}>
                {route.scannedToday ?? 0}/{route.checkpointCount ?? 0} checkpoints today
              </Text>
              {late ? (
                <Button
                  label="Mark missed"
                  icon="alert-outline"
                  tone="danger"
                  disabled={!online}
                  busy={acting === route.id}
                  onPress={() => void onMissed(route.id)}
                />
              ) : null}
            </Card>
          );
        }
        const scan = row.item;
        return (
          <Card>
            <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>
              {scan.checkpointCode ?? scan.checkpointName ?? 'Checkpoint'}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 13 }}>
              {names[scan.guardId] ?? scan.guardId.slice(0, 8)} ·{' '}
              {new Date(scan.scannedAt).toLocaleString()}
            </Text>
          </Card>
        );
      }}
    />
  );
}
