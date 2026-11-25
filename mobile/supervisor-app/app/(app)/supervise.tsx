import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSiteDuty } from '@/hooks/useSiteDuty';
import { guardNameMap, listGuards } from '@/services/guards';
import { listDeployments, type Deployment } from '@/services/operations';
import { colors } from '@/ui/theme';
import { Banner, Card, Empty, IconBadge, Section, StatusPill } from '@/ui/ui';

export default function SuperviseScreen() {
  const { site } = useSiteDuty();
  const [rows, setRows] = useState<Deployment[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!site?.id) return;
    setBusy(true);
    setError(null);
    try {
      const [deployments, guards] = await Promise.all([
        listDeployments(),
        listGuards().catch(() => []),
      ]);
      setRows(
        deployments.filter((d) => d.siteId === site.id && d.status === 'ACTIVE'),
      );
      setNames(guardNameMap(guards));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load deployments');
    } finally {
      setBusy(false);
    }
  }, [site?.id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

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
            icon="people-outline"
            text="Guards with an active deployment at this site. Escalation stays on the Alerts tab."
          />
          {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}
          <Section title="On post" icon="shield-checkmark-outline" />
          {busy && rows.length === 0 ? <ActivityIndicator color={colors.navy} /> : null}
        </View>
      }
      ListEmptyComponent={
        busy ? null : (
          <Card>
            <Empty icon="people-outline" title="No active deployment at this site" />
          </Card>
        )
      }
      renderItem={({ item }) => (
        <Card>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <IconBadge name="person-outline" />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>
                {names[item.guardId] ?? item.guardId.slice(0, 8)}
              </Text>
              <StatusPill value={item.status} />
              <Text style={{ color: colors.muted, fontSize: 13 }}>
                From {new Date(item.startDate).toLocaleDateString()}
                {item.contractNumber ? ` · ${item.contractNumber}` : ''}
              </Text>
            </View>
          </View>
        </Card>
      )}
    />
  );
}
