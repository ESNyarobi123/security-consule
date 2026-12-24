import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { useOnline } from '@/hooks/useOnline';
import { useSiteDuty } from '@/hooks/useSiteDuty';
import {
  acknowledgeAlert,
  escalateAlert,
  listFieldAlerts,
  type FieldAlert,
} from '@/services/alerts';
import { guardNameMap, listGuards } from '@/services/guards';
import { siteLabel } from '@/services/sites';
import { colors } from '@/ui/theme';
import { Banner, Button, Card, Choice, Choices, Empty, Section, StatusPill } from '@/ui/ui';

const ESCALATE_ROLES: Record<string, string[]> = {
  SUPERVISOR: [
    'SUPERVISOR',
    'FIELD_OFFICER',
    'BRANCH_MANAGER',
    'OPERATIONS_MANAGER',
    'SUPER_ADMIN',
  ],
  FIELD: [
    'FIELD_OFFICER',
    'BRANCH_MANAGER',
    'OPERATIONS_MANAGER',
    'SUPER_ADMIN',
  ],
  BOM: ['BRANCH_MANAGER', 'OPERATIONS_MANAGER', 'SUPER_ADMIN'],
};

function canEscalateStage(stage: string | undefined, roles: string[]): boolean {
  if (!stage || stage === 'CONTROL') return false;
  const allowed = ESCALATE_ROLES[stage];
  if (!allowed) return false;
  return roles.some((r) => allowed.includes(r));
}

type Filter = 'open' | 'high' | 'acked' | 'all';

export default function AlertsScreen() {
  const online = useOnline();
  const { user } = useAuth();
  const { sites } = useSiteDuty();
  const [rows, setRows] = useState<FieldAlert[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<Filter>('open');
  const [busy, setBusy] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      // No siteId — the server scopes the list to every assigned site.
      const [alerts, guards] = await Promise.all([
        listFieldAlerts(),
        listGuards().catch(() => []),
      ]);
      setRows(
        [...alerts].sort((a, b) => {
          if (a.acknowledged !== b.acknowledged) return a.acknowledged ? 1 : -1;
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        }),
      );
      setNames(guardNameMap(guards));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load alerts');
    } finally {
      setBusy(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const visible = useMemo(() => {
    if (filter === 'open') return rows.filter((r) => !r.acknowledged);
    if (filter === 'high') {
      return rows.filter((r) => r.severity?.toUpperCase() === 'HIGH' && !r.acknowledged);
    }
    if (filter === 'acked') return rows.filter((r) => r.acknowledged);
    return rows;
  }, [rows, filter]);

  async function onAck(id: string) {
    if (!online) return;
    setActing(`ack-${id}`);
    setError(null);
    try {
      await acknowledgeAlert(id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ack failed');
    } finally {
      setActing(null);
    }
  }

  async function onEscalate(id: string) {
    if (!online) return;
    setActing(`esc-${id}`);
    setError(null);
    try {
      await escalateAlert(id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Escalate failed');
    } finally {
      setActing(null);
    }
  }

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 28 }}
      data={visible}
      keyExtractor={(item) => item.id}
      refreshControl={
        <RefreshControl refreshing={busy} onRefresh={() => void load()} tintColor={colors.navy} />
      }
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          <Banner
            icon="git-network-outline"
            text="Escalate Supervisor → Field → Branch manager → Control. A guard cannot escalate."
          />
          {!online ? (
            <Banner tone="warn" icon="cloud-offline-outline" text="Offline — acknowledge and escalate are closed." />
          ) : null}
          {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}
          <Section title="Field alerts" icon="notifications-outline" />
          <Choices>
            <Choice label="Open" icon="alert-circle-outline" active={filter === 'open'} onPress={() => setFilter('open')} />
            <Choice label="High" icon="flame-outline" active={filter === 'high'} onPress={() => setFilter('high')} />
            <Choice label="Acknowledged" icon="checkmark-outline" active={filter === 'acked'} onPress={() => setFilter('acked')} />
            <Choice label="All" icon="layers-outline" active={filter === 'all'} onPress={() => setFilter('all')} />
          </Choices>
          {busy && rows.length === 0 ? (
            <ActivityIndicator color={colors.navy} />
          ) : null}
        </View>
      }
      ListEmptyComponent={
        busy ? null : (
          <Card>
            <Empty icon="notifications-off-outline" title="No alerts in this view" />
          </Card>
        )
      }
      renderItem={({ item }) => {
        const high = item.severity?.toUpperCase() === 'HIGH';
        const guardLabel = item.guardId
          ? names[item.guardId] ?? item.guardId.slice(0, 8)
          : 'Site';
        const canEscalate =
          !item.acknowledged &&
          canEscalateStage(item.escalationStage, user?.roles ?? []);
        return (
          <Card style={high && !item.acknowledged ? { borderColor: '#F3C7C7' } : undefined}>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <StatusPill value={item.severity} />
              <StatusPill value={item.acknowledged ? 'Acknowledged' : 'Open'} />
              {item.escalationStage ? <StatusPill value={item.escalationStage} /> : null}
            </View>
            <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>
              {item.alertType
                .split('_')
                .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
                .join(' ')}
            </Text>
            <Text style={{ color: colors.ink, fontSize: 14, lineHeight: 20 }}>
              {item.message.replace(/\s*\[[0-9a-f-]{16,}[^\]]*\]/gi, '').trim()}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 12 }}>
              {siteLabel(sites.find((s) => s.id === item.siteId), item.siteId)} ·{' '}
              {guardLabel} · {new Date(item.createdAt).toLocaleString()}
            </Text>
            {!item.acknowledged ? (
              <Button
                label="Acknowledge"
                icon="checkmark-outline"
                disabled={!online}
                busy={acting === `ack-${item.id}`}
                onPress={() => void onAck(item.id)}
              />
            ) : null}
            {canEscalate ? (
              <Button
                label="Escalate"
                icon="arrow-up-outline"
                tone="ghost"
                disabled={!online}
                busy={acting === `esc-${item.id}`}
                onPress={() => void onEscalate(item.id)}
              />
            ) : null}
          </Card>
        );
      }}
    />
  );
}
