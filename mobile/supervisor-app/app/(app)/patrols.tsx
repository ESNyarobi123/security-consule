import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useOnline } from '@/hooks/useOnline';
import { useSiteDuty } from '@/hooks/useSiteDuty';
import { guardNameMap, listGuards } from '@/services/guards';
import { siteLabel } from '@/services/sites';
import {
  createCheckpoint,
  createPatrolRoute,
  listCheckpoints,
  listPatrolRoutes,
  listPatrolScans,
  markRouteMissed,
  type Checkpoint,
  type PatrolRoute,
  type PatrolScan,
} from '@/services/patrols';
import { colors } from '@/ui/theme';
import { Banner, Button, Card, Choice, Choices, Empty, Field, Section, StatusPill } from '@/ui/ui';

/** "HH:MM" 24h clock to minutes from midnight, or null when it does not parse. */
function parseDueMinutes(text: string): number | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(text.trim());
  if (!match) return null;
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return minutes <= 1439 ? minutes : null;
}

export default function PatrolsScreen() {
  const online = useOnline();
  const { sites } = useSiteDuty();
  const [routes, setRoutes] = useState<PatrolRoute[]>([]);
  const [scans, setScans] = useState<PatrolScan[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [board, setBoard] = useState<'routes' | 'scans'>('routes');
  const [busy, setBusy] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // New-route form state.
  const [showForm, setShowForm] = useState(false);
  const [routeSiteId, setRouteSiteId] = useState<string | null>(null);
  const [routeName, setRouteName] = useState('');
  const [routeDue, setRouteDue] = useState('23:00');
  const [siteCheckpoints, setSiteCheckpoints] = useState<Checkpoint[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [cpName, setCpName] = useState('');
  const [cpCode, setCpCode] = useState('');
  const [cpBusy, setCpBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      // No siteId — routes and scans cover every assigned site.
      const [r, s, guards] = await Promise.all([
        listPatrolRoutes(),
        listPatrolScans().catch(() => []),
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
  }, []);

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

  // ---- New route form ----

  /** Load the chosen site's checkpoints and reset the ordered pick. */
  const loadSiteCheckpoints = useCallback(async (siteId: string) => {
    setSiteCheckpoints([]);
    setPicked([]);
    setFormError(null);
    try {
      setSiteCheckpoints(await listCheckpoints(siteId));
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Failed to load checkpoints');
    }
  }, []);

  function pickSite(id: string) {
    setRouteSiteId(id);
    void loadSiteCheckpoints(id);
  }

  function addToPicked(id: string) {
    setPicked((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }

  function removeFromPicked(id: string) {
    setPicked((prev) => prev.filter((item) => item !== id));
  }

  function movePicked(id: string, delta: -1 | 1) {
    setPicked((prev) => {
      const index = prev.indexOf(id);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function onAddCheckpoint() {
    if (!routeSiteId || !online) return;
    const name = cpName.trim();
    if (!name) {
      setFormError('Checkpoint name is required.');
      return;
    }
    setCpBusy(true);
    setFormError(null);
    try {
      const code = cpCode.trim() || `CP-${siteCheckpoints.length + 1}`;
      const created = await createCheckpoint({
        siteId: routeSiteId,
        code,
        name,
      });
      setSiteCheckpoints((prev) => [...prev, created]);
      setPicked((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
      setCpName('');
      setCpCode('');
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Add checkpoint failed');
    } finally {
      setCpBusy(false);
    }
  }

  async function onSaveRoute() {
    if (!routeSiteId || !online) return;
    const name = routeName.trim();
    if (!name) {
      setFormError('Route name is required.');
      return;
    }
    if (picked.length === 0) {
      setFormError('Pick at least one checkpoint, in order.');
      return;
    }
    const due = routeDue.trim() ? parseDueMinutes(routeDue) : null;
    if (routeDue.trim() && due === null) {
      setFormError('Due time must be a 24h time like 23:00.');
      return;
    }
    setSaveBusy(true);
    setFormError(null);
    try {
      await createPatrolRoute({
        siteId: routeSiteId,
        name,
        checkpointIds: picked,
        ...(due !== null ? { dueMinutesFromMidnight: due } : {}),
      });
      setShowForm(false);
      setRouteName('');
      setRouteDue('23:00');
      setRouteSiteId(null);
      setSiteCheckpoints([]);
      setPicked([]);
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Save route failed');
    } finally {
      setSaveBusy(false);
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
            text="Today's route coverage and SLA at your sites. This phone does not show a map or scan a checkpoint."
          />
          {!online ? (
            <Banner tone="warn" icon="cloud-offline-outline" text="Offline — mark missed and saving are closed." />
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
          <Button
            label={showForm ? 'Close new route' : 'New route'}
            icon={showForm ? 'close-outline' : 'add-circle-outline'}
            tone={showForm ? 'ghost' : 'navy'}
            disabled={!online}
            onPress={() => setShowForm(!showForm)}
          />
          {showForm ? (
            <Card>
              <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>
                Set a patrol route
              </Text>
              <Text style={{ color: colors.muted, fontSize: 13 }}>
                Pick the site, name the route, then order its checkpoints.
              </Text>
              {formError ? (
                <Banner tone="error" icon="alert-circle" text={formError} />
              ) : null}
              <Section title="Site" icon="business-outline" />
              <Choices>
                {sites.map((item) => (
                  <Choice
                    key={item.id}
                    label={item.code}
                    icon="location-outline"
                    active={item.id === routeSiteId}
                    onPress={() => pickSite(item.id)}
                  />
                ))}
              </Choices>
              <Section title="Route" icon="git-branch-outline" />
              <Field
                icon="create-outline"
                placeholder="Route name (e.g. Night perimeter loop)"
                value={routeName}
                onChangeText={setRouteName}
              />
              <Field
                icon="time-outline"
                placeholder="Due time (HH:MM, default 23:00)"
                value={routeDue}
                onChangeText={setRouteDue}
                keyboardType="numbers-and-punctuation"
              />
              <Section title="Checkpoints in order" icon="qr-code-outline" />
              {picked.length === 0 ? (
                <Text style={{ color: colors.muted, fontSize: 13 }}>
                  No checkpoints picked yet. Add them below in walking order.
                </Text>
              ) : (
                picked.map((id, index) => {
                  const checkpoint = siteCheckpoints.find((c) => c.id === id);
                  return (
                    <View
                      key={id}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        backgroundColor: colors.canvas,
                        borderRadius: 12,
                        padding: 10,
                      }}
                    >
                      <Text style={{ color: colors.accentInk, fontWeight: '700', minWidth: 18 }}>
                        {index + 1}.
                      </Text>
                      <Text style={{ color: colors.ink, flex: 1, fontWeight: '600' }}>
                        {checkpoint
                          ? `${checkpoint.code} · ${checkpoint.name}`
                          : id.slice(0, 8)}
                      </Text>
                      <Pressable
                        hitSlop={8}
                        onPress={() => movePicked(id, -1)}
                        disabled={index === 0}
                      >
                        <Ionicons
                          name="arrow-up-outline"
                          size={18}
                          color={index === 0 ? colors.line : colors.accentInk}
                        />
                      </Pressable>
                      <Pressable
                        hitSlop={8}
                        onPress={() => movePicked(id, 1)}
                        disabled={index === picked.length - 1}
                      >
                        <Ionicons
                          name="arrow-down-outline"
                          size={18}
                          color={index === picked.length - 1 ? colors.line : colors.accentInk}
                        />
                      </Pressable>
                      <Pressable hitSlop={8} onPress={() => removeFromPicked(id)}>
                        <Ionicons name="trash-outline" size={18} color={colors.danger} />
                      </Pressable>
                    </View>
                  );
                })
              )}
              {siteCheckpoints.length > picked.length ? (
                <>
                  <Text style={{ color: colors.muted, fontSize: 13 }}>
                    Tap to add a checkpoint to the route:
                  </Text>
                  <Choices>
                    {siteCheckpoints
                      .filter((c) => !picked.includes(c.id))
                      .map((checkpoint) => (
                        <Choice
                          key={checkpoint.id}
                          label={`${checkpoint.code} · ${checkpoint.name}`}
                          icon="add-outline"
                          onPress={() => addToPicked(checkpoint.id)}
                        />
                      ))}
                  </Choices>
                </>
              ) : null}
              <Section title="Add a checkpoint" icon="add-circle-outline" />
              <Field
                icon="create-outline"
                placeholder="Checkpoint name (e.g. Main gate)"
                value={cpName}
                onChangeText={setCpName}
              />
              <Field
                icon="qr-code-outline"
                placeholder="Code (optional, e.g. CP-GATE-01)"
                value={cpCode}
                onChangeText={setCpCode}
              />
              <Button
                label="Add checkpoint"
                icon="add-outline"
                tone="ghost"
                disabled={!online || !routeSiteId || cpBusy}
                busy={cpBusy}
                onPress={() => void onAddCheckpoint()}
              />
              {!routeSiteId ? (
                <Text style={{ color: colors.muted, fontSize: 12 }}>
                  Pick a site first — checkpoints belong to one site.
                </Text>
              ) : null}
              <Button
                label="Save route"
                icon="checkmark-outline"
                disabled={!online || !routeSiteId}
                busy={saveBusy}
                onPress={() => void onSaveRoute()}
              />
            </Card>
          ) : null}
          {busy && data.length === 0 ? <ActivityIndicator color={colors.navy} /> : null}
        </View>
      }
      ListEmptyComponent={
        busy ? null : (
          <Card>
            <Empty
              icon="walk-outline"
              title={board === 'routes' ? 'No routes at your sites' : 'No scans yet today'}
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
              <Text style={{ color: colors.accentInk, fontSize: 12, fontWeight: '700' }}>
                {siteLabel(
                  sites.find((s) => s.id === route.siteId),
                  route.siteId,
                )}
              </Text>
              <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>
                {route.name}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 13 }}>
                {route.scannedToday ?? 0}/{route.checkpointCount ?? 0} checkpoints today
                {route.checkpoints?.length
                  ? ` · ${route.checkpoints
                      .map((c) => c.code)
                      .join(' → ')}`
                  : ''}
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
            <Text style={{ color: colors.accentInk, fontSize: 12, fontWeight: '700' }}>
              {siteLabel(
                sites.find((s) => s.id === scan.siteId),
                scan.siteId,
              )}
            </Text>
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
