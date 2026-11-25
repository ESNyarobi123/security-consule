import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useOnline } from '@/hooks/useOnline';
import { useSiteDuty } from '@/hooks/useSiteDuty';
import {
  approveAttendance,
  listAttendance,
  supervisorClockIn,
  type AttendanceRecord,
} from '@/services/attendance';
import { guardNameMap, listGuards } from '@/services/guards';
import { listDeployments, type Deployment } from '@/services/operations';
import { colors } from '@/ui/theme';
import { Banner, Button, Card, Empty, Field, Section, StatusPill } from '@/ui/ui';

export default function AttendanceScreen() {
  const online = useOnline();
  const { site } = useSiteDuty();
  const [rows, setRows] = useState<AttendanceRecord[]>([]);
  const [deployed, setDeployed] = useState<Deployment[]>([]);
  const [openGuardIds, setOpenGuardIds] = useState<Set<string>>(new Set());
  const [names, setNames] = useState<Record<string, string>>({});
  // Review 2026-11-25 (HIGH): per-guard remark (keyed by deployment id) — a
  // shared field let a note typed for one guard be submitted on another.
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!site?.id) return;
    setBusy(true);
    setError(null);
    try {
      const [attendance, pending, guards, deployments] = await Promise.all([
        listAttendance(site.id),
        listAttendance(site.id, false),
        listGuards().catch(() => []),
        listDeployments().catch(() => []),
      ]);
      setRows(pending);
      setNames(guardNameMap(guards));
      setDeployed(
        deployments.filter((d) => d.siteId === site.id && d.status === 'ACTIVE'),
      );
      setOpenGuardIds(
        new Set(attendance.filter((r) => !r.clockOutAt).map((r) => r.guardId)),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load attendance');
    } finally {
      setBusy(false);
    }
  }, [site?.id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const clockable = deployed.filter((d) => !openGuardIds.has(d.guardId));

  async function onApprove(id: string) {
    if (!online) return;
    setActing(id);
    setError(null);
    try {
      await approveAttendance(id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approve failed');
    } finally {
      setActing(null);
    }
  }

  async function onClockIn(deploymentId: string, guardId: string) {
    if (!online || !site?.id) return;
    setActing(`in-${guardId}`);
    setError(null);
    try {
      await supervisorClockIn({
        guardId,
        siteId: site.id,
        remarks: (remarks[deploymentId] ?? '').trim() || undefined,
      });
      setRemarks((prev) => ({ ...prev, [deploymentId]: '' }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Clock-in failed');
    } finally {
      setActing(null);
    }
  }

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 28 }}
      data={rows}
      keyExtractor={(item) => item.id}
      refreshControl={
        <RefreshControl refreshing={busy} onRefresh={() => void load()} tintColor={colors.navy} />
      }
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          <Banner
            icon="information-circle-outline"
            text="Approve a guard's punch. You cannot approve your own. Clock someone in only when their device failed."
          />
          {!online ? (
            <Banner tone="warn" icon="cloud-offline-outline" text="Offline — actions are closed." />
          ) : null}
          {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}
          <Section title="Supervisor clock-in" icon="log-in-outline" />
          {clockable.length === 0 ? (
            <Card>
              <Empty
                icon="people-outline"
                title="Everyone on post is already clocked in"
                body="Deployed guards with an open punch do not appear here."
              />
            </Card>
          ) : (
            clockable.map((d) => (
              <Card key={d.id}>
                <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>
                  {names[d.guardId] ?? d.guardId.slice(0, 8)}
                </Text>
                <StatusPill value="Not clocked in" />
                <Field
                  icon="create-outline"
                  placeholder="Optional note for this clock-in"
                  value={remarks[d.id] ?? ''}
                  onChangeText={(text) =>
                    setRemarks((prev) => ({ ...prev, [d.id]: text }))
                  }
                />
                <Button
                  label="Clock in"
                  icon="log-in-outline"
                  tone="navy"
                  disabled={!online}
                  busy={acting === `in-${d.guardId}`}
                  onPress={() => void onClockIn(d.id, d.guardId)}
                />
              </Card>
            ))
          )}
          <Section title="Waiting for approval" icon="checkmark-done-outline" />
          {busy && rows.length === 0 ? (
            <ActivityIndicator color={colors.navy} style={{ marginTop: 12 }} />
          ) : null}
        </View>
      }
      ListEmptyComponent={
        busy ? null : (
          <Card>
            <Empty
              icon="checkmark-circle-outline"
              title="Nothing waiting"
              body="Pending punches for this site will show here."
            />
          </Card>
        )
      }
      renderItem={({ item }) => {
        const clockIn = item.clockInAt
          ? new Date(item.clockInAt).toLocaleString()
          : '—';
        return (
          <Card>
            <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>
              {names[item.guardId] ?? item.guardId.slice(0, 8)}
            </Text>
            <StatusPill value={item.clockOutAt ? 'Clocked out' : 'On duty'} />
            <Text style={{ color: colors.muted, fontSize: 13 }}>
              In {clockIn}
              {item.syncStatus ? ` · ${item.syncStatus}` : ''}
            </Text>
            <Button
              label="Approve"
              icon="checkmark-outline"
              disabled={!online}
              busy={acting === item.id}
              onPress={() => void onApprove(item.id)}
            />
          </Card>
        );
      }}
    />
  );
}
