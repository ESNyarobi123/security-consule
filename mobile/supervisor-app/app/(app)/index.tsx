import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { BOARD_POLL_MS } from '@/constants/config';
import { useAuth } from '@/hooks/useAuth';
import { useOnline } from '@/hooks/useOnline';
import { useSiteDuty } from '@/hooks/useSiteDuty';
import { listFieldAlerts } from '@/services/alerts';
import { listPendingAlertness } from '@/services/alertness';
import { listAttendance, type SupervisorBranchScope, type SupervisorVisitSite } from '@/services/attendance';
import { listIncidents } from '@/services/incidents';
import { listDeployments } from '@/services/operations';
import { colors } from '@/ui/theme';
import { Banner, Card, Choice, Choices, Empty, Section, StatusPill } from '@/ui/ui';
import type { IconName } from '@/ui/ui';

type BoardCounts = {
  onDuty: number;
  deployed: number;
  unackedAlerts: number;
  pendingApprovals: number;
  pendingAlertness: number;
  openIncidents: number;
};

const EMPTY: BoardCounts = {
  onDuty: 0,
  deployed: 0,
  unackedAlerts: 0,
  pendingApprovals: 0,
  pendingAlertness: 0,
  openIncidents: 0,
};

function bump(counts: BoardCounts, patch: Partial<BoardCounts>): BoardCounts {
  return {
    onDuty: counts.onDuty + (patch.onDuty ?? 0),
    deployed: counts.deployed + (patch.deployed ?? 0),
    unackedAlerts: counts.unackedAlerts + (patch.unackedAlerts ?? 0),
    pendingApprovals: counts.pendingApprovals + (patch.pendingApprovals ?? 0),
    pendingAlertness: counts.pendingAlertness + (patch.pendingAlertness ?? 0),
    openIncidents: counts.openIncidents + (patch.openIncidents ?? 0),
  };
}

/** Focus tokens: 'dedicated' | 'site:<id>' | 'branch:<id>' | 'branches'. */
function defaultFocus(
  mineSites: SupervisorVisitSite[],
  branchScope: SupervisorBranchScope[],
): string {
  if (mineSites.length > 0) return 'dedicated';
  if (branchScope.length === 1) return `branch:${branchScope[0].id}`;
  if (branchScope.length > 1) return 'branches';
  return 'dedicated';
}

export default function LiveBoardScreen() {
  const { user } = useAuth();
  const online = useOnline();
  const {
    ready,
    sites,
    dedicatedSites,
    branchScope,
    error: siteError,
    refresh: refreshSite,
    selectSite,
  } = useSiteDuty();
  const [focus, setFocus] = useState<string>('dedicated');
  const [bySite, setBySite] = useState<Record<string, BoardCounts>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A site-scoped supervisor has direct site grants; an overall supervisor is
  // granted a branch (the backend expands it into active sites). Older API
  // responses may omit `dedicated` — treat that as "all mine" when no branch.
  const hasDedicatedFlag = sites.some((s) => s.dedicated === true);
  const legacyAllMine =
    sites.length > 0 && branchScope.length === 0 && !hasDedicatedFlag;
  const mineSites = useMemo(
    () =>
      dedicatedSites.length > 0
        ? dedicatedSites
        : legacyAllMine
          ? sites
          : [],
    [dedicatedSites, legacyAllMine, sites],
  );
  const isOverall = branchScope.length > 0;

  // Keep the focus on a valid option when access changes after a refresh.
  useEffect(() => {
    if (!ready) return;
    if (focus === 'dedicated') {
      if (mineSites.length === 0 && branchScope.length > 0) {
        setFocus(defaultFocus(mineSites, branchScope));
      }
      return;
    }
    if (focus === 'branches') {
      if (branchScope.length === 0) {
        setFocus(defaultFocus(mineSites, branchScope));
      }
      return;
    }
    if (focus.startsWith('site:')) {
      const id = focus.slice(5);
      if (!mineSites.some((s) => s.id === id)) {
        setFocus(defaultFocus(mineSites, branchScope));
      }
      return;
    }
    if (focus.startsWith('branch:')) {
      const id = focus.slice(7);
      if (!branchScope.some((b) => b.id === id)) {
        setFocus(defaultFocus(mineSites, branchScope));
      }
    }
  }, [ready, focus, mineSites, branchScope]);

  const focusSiteIds = useMemo(() => {
    if (!ready) return [];
    const known = new Set(sites.map((s) => s.id));
    if (focus.startsWith('site:')) {
      const id = focus.slice(5);
      return known.has(id) ? [id] : [];
    }
    if (focus.startsWith('branch:')) {
      const branch = branchScope.find((b) => b.id === focus.slice(7));
      return (branch?.siteIds ?? []).filter((id) => known.has(id));
    }
    if (focus === 'branches') {
      return [
        ...new Set(
          branchScope.flatMap((b) => b.siteIds).filter((id) => known.has(id)),
        ),
      ];
    }
    return mineSites.map((s) => s.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, focus, branchScope, mineSites, sites]);

  const loadCounts = useCallback(async () => {
    if (!online || sites.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      // One fetch per endpoint, no siteId — the server scopes every list to
      // the supervisor's sites; the board groups client-side.
      const [attendance, pending, alerts, incidents, deployments, alertness] =
        await Promise.all([
          listAttendance(),
          listAttendance(undefined, false),
          listFieldAlerts(undefined, false),
          listIncidents(),
          listDeployments().catch(() => []),
          listPendingAlertness().catch(() => []),
        ]);
      const next: Record<string, BoardCounts> = {};
      const add = (siteId: string, patch: Partial<BoardCounts>) => {
        next[siteId] = bump(next[siteId] ?? EMPTY, patch);
      };
      for (const row of attendance) {
        if (!row.clockOutAt) add(row.siteId, { onDuty: 1 });
      }
      for (const row of pending) add(row.siteId, { pendingApprovals: 1 });
      for (const alert of alerts) add(alert.siteId, { unackedAlerts: 1 });
      for (const incident of incidents) {
        if (incident.status === 'OPEN' || incident.status === 'INVESTIGATING') {
          add(incident.siteId, { openIncidents: 1 });
        }
      }
      for (const deployment of deployments) {
        if (deployment.status === 'ACTIVE') add(deployment.siteId, { deployed: 1 });
      }
      for (const check of alertness) add(check.siteId, { pendingAlertness: 1 });
      setBySite(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load board');
    } finally {
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, sites.length]);

  useFocusEffect(
    useCallback(() => {
      void refreshSite();
    }, [refreshSite]),
  );

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  useEffect(() => {
    if (!online || sites.length === 0) return;
    const id = setInterval(() => void loadCounts(), BOARD_POLL_MS);
    return () => clearInterval(id);
  }, [online, sites.length, loadCounts]);

  const countsFor = useCallback(
    (siteIds: string[]) =>
      siteIds.reduce(
        (sum, id) => bump(sum, bySite[id] ?? EMPTY),
        EMPTY,
      ),
    [bySite],
  );

  const shown = useMemo(
    () => countsFor(focusSiteIds),
    [countsFor, focusSiteIds],
  );

  const activeBranch = focus.startsWith('branch:')
    ? branchScope.find((b) => b.id === focus.slice(7))
    : focus === 'branches'
      ? null
      : null;
  const focusedSite = focus.startsWith('site:')
    ? (sites.find((s) => s.id === focus.slice(5)) ?? null)
    : null;
  const rolledUp = !focusedSite;
  const scopeTitle = !ready
    ? 'Loading sites…'
    : sites.length === 0
      ? 'No site assigned'
      : focus === 'branches'
        ? `All branches · ${branchScope.length}`
        : activeBranch
          ? activeBranch.name
          : focusedSite
            ? focusedSite.name
            : isOverall && mineSites.length === 0
              ? branchScope[0]?.name ?? 'Ops branch'
              : mineSites.length > 1
                ? `My sites · ${mineSites.length}`
                : (mineSites[0]?.name ?? 'No site assigned');
  const scopeSubtitle = !ready
    ? ''
    : focus === 'branches'
      ? 'Ops branch roll-up'
      : activeBranch
        ? `Ops branch · ${focusSiteIds.length} site${focusSiteIds.length === 1 ? '' : 's'}`
        : focusedSite
          ? focusedSite.code
          : isOverall && mineSites.length === 0
            ? 'Overall branch supervision'
            : mineSites.length > 0
              ? `${mineSites.length} dedicated site${mineSites.length === 1 ? '' : 's'}`
              : '';

  const today = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const showChoices =
    ready &&
    (mineSites.length > 1 ||
      branchScope.length > 0 ||
      (mineSites.length > 0 && isOverall));

  const onPickSite = (id: string) => {
    setFocus(`site:${id}`);
    void selectSite(id);
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={busy}
          onRefresh={() => {
            void refreshSite();
            void loadCounts();
          }}
          tintColor={colors.navy}
        />
      }
    >
      <View style={styles.hero}>
        <Text style={styles.kicker}>{today}</Text>
        <Text style={styles.siteName}>{scopeTitle}</Text>
        <Text style={styles.officer}>
          {user?.fullName ?? 'Supervisor'}
          {scopeSubtitle ? ` · ${scopeSubtitle}` : ''}
        </Text>
        <View style={styles.pills}>
          <View style={[styles.pill, online ? styles.pillOn : styles.pillOff]}>
            <Ionicons
              name={online ? 'wifi' : 'cloud-offline-outline'}
              size={14}
              color={online ? colors.ok : colors.danger}
            />
            <Text style={[styles.pillText, { color: online ? colors.ok : colors.danger }]}>
              {online ? 'Online' : 'Offline'}
            </Text>
          </View>
          <View style={styles.pill}>
            <Ionicons name="refresh-outline" size={14} color={colors.accentInk} />
            <Text style={styles.pillText}>Updates every 20s</Text>
          </View>
        </View>
      </View>

      {!online ? (
        <Banner
          tone="warn"
          icon="cloud-offline-outline"
          text="You are offline. Counts pause and actions stay closed until the connection returns."
        />
      ) : null}
      {siteError || error ? (
        <Banner tone="error" icon="alert-circle" text={siteError || error || ''} />
      ) : null}
      {ready && sites.length === 0 ? (
        <Banner
          tone="warn"
          icon="business-outline"
          text="No sites assigned. Ask your manager to assign one or more sites in User access."
        />
      ) : null}

      {showChoices ? (
        <Choices>
          {mineSites.length > 1 ? (
            <Choice
              label={`My sites ${mineSites.length}`}
              icon="layers-outline"
              active={focus === 'dedicated'}
              onPress={() => setFocus('dedicated')}
            />
          ) : null}
          {mineSites.map((item) => (
            <Choice
              key={item.id}
              label={item.code}
              icon="location-outline"
              active={focus === `site:${item.id}`}
              onPress={() => onPickSite(item.id)}
            />
          ))}
          {branchScope.length > 1 ? (
            <Choice
              label={`All branches ${branchScope.length}`}
              icon="business-outline"
              active={focus === 'branches'}
              onPress={() => setFocus('branches')}
            />
          ) : null}
          {branchScope.map((branch) => (
            <Choice
              key={branch.id}
              label={branch.name}
              icon="business-outline"
              active={focus === `branch:${branch.id}`}
              onPress={() => setFocus(`branch:${branch.id}`)}
            />
          ))}
        </Choices>
      ) : null}

      <Section title="Your sites" icon="business-outline" />
      {mineSites.length > 0 ? (
        mineSites.map((item) => (
          <SiteCard
            key={item.id}
            site={item}
            counts={bySite[item.id] ?? EMPTY}
            showCounts={ready && mineSites.length > 1}
            active={focus === `site:${item.id}`}
            onPress={() => onPickSite(item.id)}
          />
        ))
      ) : ready && sites.length > 0 ? (
        <Card>
          <Empty
            icon="business-outline"
            title="No sites dedicated directly to you"
            body={
              isOverall
                ? 'You supervise branch operations — see the Ops branch section above.'
                : 'Ask your manager to assign sites in User access.'
            }
          />
        </Card>
      ) : null}

      {isOverall ? (
        <>
          <Section title="Ops branch" icon="business-outline" />
          {branchScope.map((branch) => {
            const ids = branch.siteIds.filter((id) =>
              sites.some((s) => s.id === id),
            );
            const counts = countsFor(ids);
            return (
              <BranchCard
                key={branch.id}
                branch={branch}
                siteCount={ids.length}
                counts={counts}
                active={focus === `branch:${branch.id}`}
                onPress={() => setFocus(`branch:${branch.id}`)}
              />
            );
          })}
        </>
      ) : null}

      <Section
        title={rolledUp ? (focusedSite ? 'This post' : scopeTitle) : 'This post'}
        icon="speedometer-outline"
      />
      <View style={styles.grid}>
        <Tile
          icon="time-outline"
          label="On duty"
          value={shown.onDuty}
          onPress={() => router.navigate('/(app)/attendance')}
        />
        <Tile
          icon="people-outline"
          label="Deployed"
          value={shown.deployed}
          onPress={() => router.navigate('/(app)/supervise')}
        />
        <Tile
          icon="notifications-outline"
          label="Open alerts"
          value={shown.unackedAlerts}
          hot={shown.unackedAlerts > 0}
          onPress={() => router.navigate('/(app)/alerts')}
        />
        <Tile
          icon="checkmark-done-outline"
          label="To approve"
          value={shown.pendingApprovals}
          onPress={() => router.navigate('/(app)/attendance')}
        />
        <Tile
          icon="pulse-outline"
          label="Alertness"
          value={shown.pendingAlertness}
          onPress={() => router.navigate('/(app)/alertness')}
        />
        <Tile
          icon="warning-outline"
          label="Incidents"
          value={shown.openIncidents}
          hot={shown.openIncidents > 0}
          onPress={() => router.navigate('/(app)/incidents')}
        />
      </View>
    </ScrollView>
  );
}

/** One directly-assigned site: visit status, today's visits, live mini roll-up. */
function SiteCard({
  site,
  counts,
  showCounts,
  active,
  onPress,
}: {
  site: SupervisorVisitSite;
  counts: BoardCounts;
  showCounts: boolean;
  active?: boolean;
  onPress: () => void;
}) {
  const badges: Array<{ label: string; value: number; hot?: boolean }> = [
    { label: 'On duty', value: counts.onDuty },
    { label: 'Deployed', value: counts.deployed },
    { label: 'Alerts', value: counts.unackedAlerts, hot: counts.unackedAlerts > 0 },
    { label: 'Checks', value: counts.pendingAlertness },
    { label: 'Incidents', value: counts.openIncidents, hot: counts.openIncidents > 0 },
  ];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.siteCard,
        active && styles.siteCardActive,
        pressed && { opacity: 0.9 },
      ]}
    >
      <View style={styles.siteHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.siteCode}>{site.code}</Text>
          <Text style={styles.siteName2}>{site.name}</Text>
        </View>
        <StatusPill value={site.openAttendanceId ? 'On visit' : 'Not clocked in'} />
      </View>
      <Text style={styles.siteVisits}>
        {site.todayVisits} visit{site.todayVisits === 1 ? '' : 's'} today
        {site.openAttendanceId && site.clockInAt
          ? ` · in since ${new Date(site.clockInAt).toLocaleTimeString()}`
          : ''}
      </Text>
      {showCounts ? (
        <View style={styles.badgeRow}>
          {badges.map((badge) => (
            <View key={badge.label} style={styles.badge}>
              <Text
                style={[
                  styles.badgeValue,
                  badge.hot && { color: colors.danger },
                ]}
              >
                {badge.value}
              </Text>
              <Text style={styles.badgeLabel}>{badge.label}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

/** Overall supervision: one ops branch and its live roll-up. */
function BranchCard({
  branch,
  siteCount,
  counts,
  active,
  onPress,
}: {
  branch: SupervisorBranchScope;
  siteCount: number;
  counts: BoardCounts;
  active?: boolean;
  onPress: () => void;
}) {
  const badges: Array<{ label: string; value: number; hot?: boolean }> = [
    { label: 'On duty', value: counts.onDuty },
    { label: 'Deployed', value: counts.deployed },
    { label: 'Alerts', value: counts.unackedAlerts, hot: counts.unackedAlerts > 0 },
    { label: 'Checks', value: counts.pendingAlertness },
    { label: 'Incidents', value: counts.openIncidents, hot: counts.openIncidents > 0 },
  ];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.siteCard,
        active && styles.siteCardActive,
        pressed && { opacity: 0.9 },
      ]}
    >
      <View style={styles.siteHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.siteCode}>OPS BRANCH</Text>
          <Text style={styles.siteName2}>{branch.name}</Text>
        </View>
        <StatusPill value={`${siteCount} site${siteCount === 1 ? '' : 's'}`} />
      </View>
      <View style={styles.badgeRow}>
        {badges.map((badge) => (
          <View key={badge.label} style={styles.badge}>
            <Text
              style={[
                styles.badgeValue,
                badge.hot && { color: colors.danger },
              ]}
            >
              {badge.value}
            </Text>
            <Text style={styles.badgeLabel}>{badge.label}</Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

function Tile({
  icon,
  label,
  value,
  hot,
  onPress,
}: {
  icon: IconName;
  label: string;
  value: number;
  hot?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && { opacity: 0.9 }]}
    >
      <View style={[styles.tileIcon, hot && styles.tileIconHot]}>
        <Ionicons
          name={icon}
          size={18}
          color={hot ? colors.danger : colors.accentInk}
        />
      </View>
      <Text style={[styles.tileValue, hot && { color: colors.danger }]}>
        {value}
      </Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 16, gap: 12, paddingBottom: 28 },
  hero: { gap: 4, paddingTop: 4 },
  kicker: {
    color: colors.accentInk,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  siteName: {
    color: colors.ink,
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  officer: { color: colors.muted, fontSize: 14, marginTop: 2 },
  pills: { flexDirection: 'row', gap: 8, marginTop: 10 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.paper,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pillOn: { backgroundColor: colors.okBg, borderColor: colors.okBg },
  pillOff: { backgroundColor: colors.dangerBg, borderColor: colors.dangerBg },
  pillText: { color: colors.accentInk, fontSize: 12, fontWeight: '700' },
  siteCard: {
    backgroundColor: colors.paper,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
    gap: 8,
  },
  siteCardActive: { borderColor: colors.accentInk, borderWidth: 1.5 },
  siteHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  siteCode: {
    color: colors.accentInk,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  siteName2: { color: colors.ink, fontSize: 17, fontWeight: '700', marginTop: 1 },
  siteVisits: { color: colors.muted, fontSize: 13 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  badge: {
    backgroundColor: colors.canvas,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 5,
    minWidth: 52,
    alignItems: 'center',
  },
  badgeValue: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  badgeLabel: { color: colors.muted, fontSize: 10, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: colors.paper,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
    gap: 6,
  },
  tileIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#DCF2E9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileIconHot: { backgroundColor: colors.dangerBg },
  tileValue: { color: colors.ink, fontSize: 28, fontWeight: '700' },
  tileLabel: { color: colors.muted, fontSize: 13, fontWeight: '600' },
});
