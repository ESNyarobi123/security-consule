import { useCallback, useEffect, useState } from 'react';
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
import { listAttendance } from '@/services/attendance';
import { listIncidents } from '@/services/incidents';
import { listDeployments } from '@/services/operations';
import { colors } from '@/ui/theme';
import { Banner, Choice, Choices, Section } from '@/ui/ui';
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

export default function LiveBoardScreen() {
  const { user } = useAuth();
  const online = useOnline();
  const {
    ready,
    sites,
    site,
    error: siteError,
    refresh: refreshSite,
    selectSite,
  } = useSiteDuty();
  const [counts, setCounts] = useState<BoardCounts>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCounts = useCallback(async () => {
    if (!site?.id || !online) return;
    setBusy(true);
    setError(null);
    try {
      const [attendance, pending, alerts, incidents, deployments, alertness] =
        await Promise.all([
          listAttendance(site.id),
          listAttendance(site.id, false),
          listFieldAlerts(site.id, false),
          listIncidents(site.id),
          listDeployments().catch(() => []),
          listPendingAlertness(site.id).catch(() => []),
        ]);
      setCounts({
        onDuty: attendance.filter((r) => !r.clockOutAt).length,
        deployed: deployments.filter(
          (d) => d.siteId === site.id && d.status === 'ACTIVE',
        ).length,
        unackedAlerts: alerts.length,
        pendingApprovals: pending.length,
        pendingAlertness: alertness.length,
        openIncidents: incidents.filter(
          (i) => i.status === 'OPEN' || i.status === 'INVESTIGATING',
        ).length,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load board');
    } finally {
      setBusy(false);
    }
  }, [site?.id, online]);

  useFocusEffect(
    useCallback(() => {
      void refreshSite();
    }, [refreshSite]),
  );

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  useEffect(() => {
    if (!online || !site?.id) return;
    const id = setInterval(() => void loadCounts(), BOARD_POLL_MS);
    return () => clearInterval(id);
  }, [online, site?.id, loadCounts]);

  const today = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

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
        <Text style={styles.siteName}>
          {site?.name ?? (ready ? 'No site assigned' : 'Loading site…')}
        </Text>
        <Text style={styles.officer}>
          {user?.fullName ?? 'Supervisor'}
          {site?.code ? ` · ${site.code}` : ''}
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

      {sites.length > 1 ? (
        <>
          <Section title="Your sites" icon="business-outline" />
          <Choices>
            {sites.map((item) => (
              <Choice
                key={item.id}
                label={item.code}
                icon="location-outline"
                active={item.id === site?.id}
                onPress={() => void selectSite(item.id)}
              />
            ))}
          </Choices>
        </>
      ) : null}

      <Section title="This post" icon="speedometer-outline" />
      <View style={styles.grid}>
        <Tile
          icon="time-outline"
          label="On duty"
          value={counts.onDuty}
          onPress={() => router.navigate('/(app)/attendance')}
        />
        <Tile
          icon="people-outline"
          label="Deployed"
          value={counts.deployed}
          onPress={() => router.navigate('/(app)/supervise')}
        />
        <Tile
          icon="notifications-outline"
          label="Open alerts"
          value={counts.unackedAlerts}
          hot={counts.unackedAlerts > 0}
          onPress={() => router.navigate('/(app)/alerts')}
        />
        <Tile
          icon="checkmark-done-outline"
          label="To approve"
          value={counts.pendingApprovals}
          onPress={() => router.navigate('/(app)/attendance')}
        />
        <Tile
          icon="pulse-outline"
          label="Alertness"
          value={counts.pendingAlertness}
          onPress={() => router.navigate('/(app)/alertness')}
        />
        <Tile
          icon="warning-outline"
          label="Incidents"
          value={counts.openIncidents}
          hot={counts.openIncidents > 0}
          onPress={() => router.navigate('/(app)/incidents')}
        />
      </View>
    </ScrollView>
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
