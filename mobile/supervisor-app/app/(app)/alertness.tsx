import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useOnline } from '@/hooks/useOnline';
import { useSiteDuty } from '@/hooks/useSiteDuty';
import {
  listAlertnessHistory,
  listPendingAlertness,
  markAlertnessMissed,
  type AlertnessCheck,
} from '@/services/alertness';
import { guardNameMap, listGuards } from '@/services/guards';
import { siteLabel } from '@/services/sites';
import { colors } from '@/ui/theme';
import { Banner, Button, Card, Choice, Choices, Empty, Field, Section, StatusPill } from '@/ui/ui';

export default function AlertnessScreen() {
  const online = useOnline();
  const { sites } = useSiteDuty();
  const [pending, setPending] = useState<AlertnessCheck[]>([]);
  const [history, setHistory] = useState<AlertnessCheck[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [board, setBoard] = useState<'pending' | 'history'>('pending');
  // Review 2026-11-25 (HIGH): per-check remark — a shared header field let a
  // note written for one check be submitted with another guard's check.
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      // No siteId — pending and history cover every assigned site.
      const [p, h, guards] = await Promise.all([
        listPendingAlertness(),
        listAlertnessHistory(),
        listGuards().catch(() => []),
      ]);
      setPending(p);
      setHistory(h);
      setNames(guardNameMap(guards));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load alertness');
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
      await markAlertnessMissed(id, (remarks[id] ?? '').trim() || undefined);
      setRemarks((prev) => ({ ...prev, [id]: '' }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mark missed failed');
    } finally {
      setActing(null);
    }
  }

  const rows = board === 'pending' ? pending : history;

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
            icon="pulse-outline"
            text="Scheduled duty checks at your sites. A past-due check can be marked missed, with a note the branch can read."
          />
          {!online ? (
            <Banner tone="warn" icon="cloud-offline-outline" text="Offline — mark missed is closed." />
          ) : null}
          {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}
          <Section title="Checks" icon="timer-outline" />
          <Choices>
            <Choice
              label={`Pending ${pending.length}`}
              icon="hourglass-outline"
              active={board === 'pending'}
              onPress={() => setBoard('pending')}
            />
            <Choice
              label={`History ${history.length}`}
              icon="time-outline"
              active={board === 'history'}
              onPress={() => setBoard('history')}
            />
          </Choices>
          {busy && rows.length === 0 ? <ActivityIndicator color={colors.navy} /> : null}
        </View>
      }
      ListEmptyComponent={
        busy ? null : (
          <Card>
            <Empty
              icon="pulse-outline"
              title={board === 'pending' ? 'No checks waiting' : 'No history yet'}
            />
          </Card>
        )
      }
      renderItem={({ item }) => {
        const label =
          names[item.guardId] || item.employeeNumber || item.guardId.slice(0, 8);
        return (
          <Card>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <StatusPill value={board === 'pending' ? 'Scheduled' : item.status} />
              {item.pastDue ? <StatusPill value="Past due" /> : null}
            </View>
            <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>{label}</Text>
            <Text style={{ color: colors.muted, fontSize: 13 }}>
              {siteLabel(sites.find((s) => s.id === item.siteId), item.siteId)} ·{' '}
              {new Date(item.scheduledAt).toLocaleString()}
            </Text>
            {item.supervisorRemarks ? (
              <Text style={{ color: colors.ink, fontSize: 13 }}>{item.supervisorRemarks}</Text>
            ) : null}
            {board === 'pending' ? (
              <>
                <Field
                  icon="create-outline"
                  placeholder={`Optional note for ${label}`}
                  value={remarks[item.id] ?? ''}
                  onChangeText={(text) =>
                    setRemarks((prev) => ({ ...prev, [item.id]: text }))
                  }
                />
                <Button
                  label="Mark missed"
                  icon="close-circle-outline"
                  tone="danger"
                  disabled={!online}
                  busy={acting === item.id}
                  onPress={() => void onMissed(item.id)}
                />
              </>
            ) : null}
          </Card>
        );
      }}
    />
  );
}
