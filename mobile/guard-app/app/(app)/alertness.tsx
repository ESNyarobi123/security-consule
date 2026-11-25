import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useOnline } from '@/hooks/useOnline';
import {
  enqueueConfirmAlertness,
  fetchAlertnessHistory,
  fetchPendingAlertness,
  formatGpsLabel,
  type AlertnessHistoryRow,
  type PendingAlertnessCheck,
} from '@/services/alertness';
import { flushOutbox, outcomeCopy } from '@/services/sync';
import { colors } from '@/ui/theme';
import { Section, Banner, Button, Card, Empty, Screen } from '@/ui/ui';

export default function AlertnessScreen() {
  const online = useOnline();
  const [checks, setChecks] = useState<PendingAlertnessCheck[]>([]);
  const [history, setHistory] = useState<AlertnessHistoryRow[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!online) {
      setError('Connect to the network to load alertness checks.');
      return;
    }
    setError(null);
    const [rows, past] = await Promise.all([
      fetchPendingAlertness(),
      fetchAlertnessHistory(),
    ]);
    setChecks(rows);
    setHistory(past);
  }, [online]);

  useFocusEffect(
    useCallback(() => {
      void load().catch((e) => {
        setError(e instanceof Error ? e.message : 'Failed to load pending');
      });
    }, [load]),
  );

  async function onRefresh() {
    if (!online) {
      setError('Pull to refresh needs a network connection.');
      return;
    }
    setRefreshing(true);
    try {
      await load();
      setMessage(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Refresh failed');
    } finally {
      setRefreshing(false);
    }
  }

  async function onConfirm(check: PendingAlertnessCheck) {
    setBusyId(check.id);
    setError(null);
    setMessage(null);
    try {
      const { gps } = await enqueueConfirmAlertness(check.id);
      const copy = outcomeCopy(
        'Confirmation sent to the office.',
        'Confirmation saved on this phone. Send it from More → Sync.',
        formatGpsLabel(gps),
        await flushOutbox(),
      );
      setMessage(copy.message);
      setError(copy.error);
      if (!copy.error) {
        setChecks((prev) => prev.filter((c) => c.id !== check.id));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Confirm failed');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Screen scroll={false}>
      <FlatList
        data={checks}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            enabled={online}
            tintColor={colors.navy}
          />
        }
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <Section title="Pending checks" icon="pulse-outline" />
            <Banner
              icon="pulse-outline"
              text="These are checks waiting on you. Confirming saves the proof on this phone, then Sync sends it."
            />
            {message ? (
              <Banner tone="ok" icon="checkmark-circle" text={message} />
            ) : null}
            {error ? (
              <Banner tone="error" icon="alert-circle" text={error} />
            ) : null}
            {!online ? (
              <Banner
                tone="warn"
                icon="cloud-offline-outline"
                text="You are offline. The list cannot refresh until you are back online."
              />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <Empty
            icon="checkmark-done-outline"
            title="Nothing waiting"
            body={
              online
                ? 'You have no alertness checks right now. Pull down to look again.'
                : 'Go online to load checks from the office.'
            }
          />
        }
        ListFooterComponent={
          <View style={{ gap: 8, marginTop: 8 }}>
            <Text
              style={{ color: colors.ink, fontSize: 13, fontWeight: '700' }}
            >
              Recent checks
            </Text>
            {history.length === 0 ? (
              <Text style={{ color: colors.muted, fontSize: 13 }}>
                No completed checks in the office record yet.
              </Text>
            ) : (
              history.map((row) => (
                <Card key={row.id}>
                  <Text
                    style={{
                      color: colors.ink,
                      fontSize: 15,
                      fontWeight: '700',
                    }}
                  >
                    {row.status}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 13 }}>
                    {new Date(row.scheduledAt).toLocaleString()}
                    {row.siteName ? ` · ${row.siteName}` : ''}
                  </Text>
                </Card>
              ))
            )}
          </View>
        }
        renderItem={({ item }) => {
          const pastDue =
            item.pastDue || new Date(item.scheduledAt).getTime() < Date.now();
          return (
            <Card>
              <Text
                style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}
              >
                {item.referenceNumber ?? 'Alertness check'}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 13 }}>
                Due {new Date(item.scheduledAt).toLocaleString()}
              </Text>
              {pastDue ? (
                <Banner
                  tone="warn"
                  icon="time-outline"
                  text="This check is late. Confirming still records it."
                />
              ) : null}
              <Button
                label="I am on post"
                icon="shield-checkmark-outline"
                busy={busyId === item.id}
                disabled={busyId !== null}
                onPress={() => void onConfirm(item)}
              />
            </Card>
          );
        }}
      />
    </Screen>
  );
}
