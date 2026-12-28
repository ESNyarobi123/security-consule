import { useCallback, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { DEVICE_TIME_DISCLAIMER } from '@/constants/config';
import { useOnline } from '@/hooks/useOnline';
import { discardRejected, listOutbox } from '@/offline/outbox';
import type { FieldEventType, OutboxRow, OutboxStatus } from '@/offline/types';
import { syncOutboxNow } from '@/services/sync';
import { colors } from '@/ui/theme';
import {
  Section,
  Choice,
  Choices,
  Banner,
  Button,
  Card,
  Empty,
  Screen,
  type IconName,
} from '@/ui/ui';

const EVENT_ICON: Record<FieldEventType, IconName> = {
  CLOCK_IN: 'log-in-outline',
  CLOCK_OUT: 'log-out-outline',
  ALERTNESS_CONFIRM: 'pulse-outline',
  PATROL_SCAN: 'walk-outline',
  PATROL_ISSUE: 'warning-outline',
  INCIDENT: 'document-text-outline',
  LOCATION_PING: 'navigate-outline',
};

const EVENT_LABEL: Record<FieldEventType, string> = {
  CLOCK_IN: 'Clock in',
  CLOCK_OUT: 'Clock out',
  ALERTNESS_CONFIRM: 'Alertness',
  PATROL_SCAN: 'Patrol scan',
  PATROL_ISSUE: 'Patrol issue',
  INCIDENT: 'Incident',
  LOCATION_PING: 'Location ping',
};

export default function OutboxScreen() {
  const online = useOnline();
  const [rows, setRows] = useState<OutboxRow[]>([]);
  const [filter, setFilter] = useState('All');
  const groups = ['All', 'Waiting', 'Sent', 'Rejected'];
  const visible = rows.filter(
    (r) =>
      filter === 'All' ||
      (filter === 'Sent' &&
        (r.status === 'ACCEPTED' || r.status === 'DUPLICATE')) ||
      (filter === 'Waiting' &&
        (r.status === 'PENDING' || r.status === 'SYNCING')) ||
      (filter === 'Rejected' && r.status === 'REJECTED'),
  );
  // Server-rejected rows are never auto-resent; only waiting rows are sendable.
  const sendable = rows.filter(
    (r) => r.status === 'PENDING' || r.status === 'SYNCING',
  ).length;
  const rejectedCount = rows.filter((r) => r.status === 'REJECTED').length;
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setRows(await listOutbox());
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  async function onDiscardRejected() {
    setError(null);
    setSummary(null);
    try {
      await discardRejected();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not clear rejected records');
    }
  }

  async function onSync() {
    setBusy(true);
    setError(null);
    setSummary(null);
    try {
      const result = await syncOutboxNow();
      const accepted = result.results.filter(
        (r) => r.status === 'ACCEPTED',
      ).length;
      const dup = result.results.filter((r) => r.status === 'DUPLICATE').length;
      const rejected = result.results.filter(
        (r) => r.status === 'REJECTED',
      ).length;
      setSummary(
        result.sent === 0
          ? 'Nothing was waiting to send.'
          : `Sent ${result.sent}: ${accepted} accepted, ${dup} already on record, ${rejected} rejected.`,
      );
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sync failed');
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen scroll={false}>
      <FlatList
        data={visible}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <Banner icon="cloud-upload-outline" text={DEVICE_TIME_DISCLAIMER} />
            <Button
              label={
                online
                  ? `Send ${sendable} waiting event${sendable === 1 ? '' : 's'}`
                  : 'Waiting for a connection'
              }
              icon="cloud-upload-outline"
              busy={busy}
              disabled={!online || sendable === 0}
              onPress={() => void onSync()}
            />
            {rejectedCount > 0 ? (
              <>
                <Banner
                  tone="warn"
                  icon="alert-circle-outline"
                  text={`${rejectedCount} record${rejectedCount === 1 ? '' : 's'} was not accepted by the office. Rejected records are not resent automatically.`}
                />
                <Button
                  label={`Discard ${rejectedCount} rejected record${rejectedCount === 1 ? '' : 's'}`}
                  icon="trash-outline"
                  tone="ghost"
                  onPress={() => void onDiscardRejected()}
                />
              </>
            ) : null}
            {summary ? (
              <Banner tone="ok" icon="checkmark-circle" text={summary} />
            ) : null}
            {error ? (
              <Banner tone="error" icon="alert-circle" text={error} />
            ) : null}
            {!online ? (
              <Banner
                tone="warn"
                icon="cloud-offline-outline"
                text="You are offline. Saved events stay on this phone until you can send them."
              />
            ) : null}
            <Section title="Event history" icon="layers-outline" />
            <Choices>
              {groups.map((g) => (
                <Choice
                  key={g}
                  label={g}
                  active={g === filter}
                  onPress={() => setFilter(g)}
                />
              ))}
            </Choices>
          </View>
        }
        ListEmptyComponent={
          <Empty
            icon="file-tray-outline"
            title={
              filter === 'All'
                ? 'Nothing saved yet'
                : 'No ' + filter.toLowerCase() + ' events'
            }
            body="Clock in, confirm alertness, or scan a patrol. Those events wait here until you send them."
          />
        }
        renderItem={({ item }) => (
          <Card>
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
            >
              <Ionicons
                name={EVENT_ICON[item.eventType]}
                size={18}
                color={colors.accentInk}
              />
              <Text style={{ flex: 1, color: colors.ink, fontWeight: '700' }}>
                {EVENT_LABEL[item.eventType]}
              </Text>
              <Text
                style={{
                  color: statusColor(item.status),
                  fontWeight: '700',
                  fontSize: 12,
                }}
              >
                {statusLabel(item.status)}
              </Text>
            </View>
            <Text style={{ color: colors.muted, fontSize: 12 }}>
              Recorded {new Date(item.deviceTime).toLocaleString()}
            </Text>
            {item.serverMessage ? (
              <Text style={{ color: colors.muted, fontSize: 12 }}>
                {item.serverMessage}
              </Text>
            ) : null}
          </Card>
        )}
      />
    </Screen>
  );
}

function statusLabel(status: OutboxStatus): string {
  switch (status) {
    case 'ACCEPTED':
      return 'Sent';
    case 'DUPLICATE':
      return 'Already sent';
    case 'REJECTED':
      return 'Rejected';
    case 'SYNCING':
      return 'Sending';
    default:
      return 'Waiting';
  }
}

function statusColor(status: OutboxStatus): string {
  switch (status) {
    case 'ACCEPTED':
      return colors.ok;
    case 'DUPLICATE':
      return colors.warn;
    case 'REJECTED':
      return colors.danger;
    case 'SYNCING':
      return '#0B57D0';
    default:
      return colors.muted;
  }
}
