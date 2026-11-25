import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useOnline } from '@/hooks/useOnline';
import { useSiteDuty } from '@/hooks/useSiteDuty';
import {
  listIncidents,
  updateStatus,
  type Incident,
} from '@/services/incidents';
import { colors } from '@/ui/theme';
import { Banner, Button, Card, Choice, Choices, Empty, Field, Section, StatusPill } from '@/ui/ui';

type Filter = 'OPEN' | 'INVESTIGATING' | 'RESOLVED' | 'ALL';

export default function IncidentsScreen() {
  const online = useOnline();
  const { site } = useSiteDuty();
  const [rows, setRows] = useState<Incident[]>([]);
  const [filter, setFilter] = useState<Filter>('ALL');
  // Review 2026-11-25 (HIGH): the note was ONE shared header field, so
  // resolving case B wrote whatever text had been typed for case A into B's
  // audit trail (resolution + closureApprovalNote). Now per incident.
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!site?.id) return;
    setBusy(true);
    setError(null);
    try {
      const all = await listIncidents(site.id);
      setRows(all.filter((i) => i.status !== 'CLOSED'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load incidents');
    } finally {
      setBusy(false);
    }
  }, [site?.id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const visible = useMemo(
    () => (filter === 'ALL' ? rows : rows.filter((row) => row.status === filter)),
    [rows, filter],
  );

  async function act(
    item: Incident,
    kind: 'INVESTIGATING' | 'RESOLVED' | 'CLOSED',
  ) {
    if (!online) return;
    setActing(`${kind}-${item.id}`);
    setError(null);
    try {
      if (kind === 'INVESTIGATING') {
        await updateStatus(item.id, { status: 'INVESTIGATING' });
      } else if (kind === 'RESOLVED') {
        const resolution = (notes[item.id] ?? '').trim();
        if (resolution.length < 8) {
          throw new Error('Enter a resolution of at least 8 characters');
        }
        await updateStatus(item.id, { status: 'RESOLVED', resolution });
      } else {
        const resolution = (notes[item.id] ?? '').trim();
        if (resolution.length < 8) {
          throw new Error('Enter a closure note of at least 8 characters');
        }
        await updateStatus(item.id, {
          status: 'CLOSED',
          resolution,
          closureApprovalNote: resolution,
        });
      }
      setNotes((prev) => ({ ...prev, [item.id]: '' }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Status update failed');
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
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={busy} onRefresh={() => void load()} tintColor={colors.navy} />
      }
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          <Banner
            icon="warning-outline"
            text="The person who reported it cannot resolve or close it. The officer who resolved it cannot approve the closure."
          />
          {!online ? (
            <Banner tone="warn" icon="cloud-offline-outline" text="Offline — status actions are closed." />
          ) : null}
          {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}
          <Section title="Open cases" icon="folder-open-outline" />
          <Choices>
            <Choice label="All" icon="layers-outline" active={filter === 'ALL'} onPress={() => setFilter('ALL')} />
            <Choice label="Open" icon="alert-circle-outline" active={filter === 'OPEN'} onPress={() => setFilter('OPEN')} />
            <Choice label="Investigating" icon="search-outline" active={filter === 'INVESTIGATING'} onPress={() => setFilter('INVESTIGATING')} />
            <Choice label="Resolved" icon="checkmark-outline" active={filter === 'RESOLVED'} onPress={() => setFilter('RESOLVED')} />
          </Choices>
          {busy && rows.length === 0 ? <ActivityIndicator color={colors.navy} /> : null}
        </View>
      }
      ListEmptyComponent={
        busy ? null : (
          <Card>
            <Empty icon="shield-checkmark-outline" title="No cases in this view" />
          </Card>
        )
      }
      renderItem={({ item }) => {
        const next = item.allowedNextStatuses ?? [];
        return (
          <Card>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <StatusPill value={item.status} />
              {item.severity ? <StatusPill value={item.severity} /> : null}
            </View>
            <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>{item.title}</Text>
            {item.incidentNumber ? (
              <Text style={{ color: colors.muted, fontSize: 12 }}>{item.incidentNumber}</Text>
            ) : null}
            {item.description ? (
              <Text style={{ color: colors.ink, fontSize: 14, lineHeight: 20 }} numberOfLines={4}>
                {item.description}
              </Text>
            ) : null}
            {item.blockedReason ? (
              <Banner tone="warn" icon="lock-closed-outline" text={item.blockedReason} />
            ) : null}
            {next.includes('RESOLVED') || next.includes('CLOSED') ? (
              <Field
                icon="create-outline"
                placeholder={
                  next.includes('RESOLVED')
                    ? 'Resolution for this case (at least 8 characters)'
                    : 'Closure note for this case (at least 8 characters)'
                }
                value={notes[item.id] ?? ''}
                onChangeText={(text) =>
                  setNotes((prev) => ({ ...prev, [item.id]: text }))
                }
                multiline
                style={{ minHeight: 72, textAlignVertical: 'top' }}
              />
            ) : null}
            {next.includes('INVESTIGATING') ? (
              <Button
                label="Investigate"
                icon="search-outline"
                tone="navy"
                disabled={!online}
                busy={acting === `INVESTIGATING-${item.id}`}
                onPress={() => void act(item, 'INVESTIGATING')}
              />
            ) : null}
            {next.includes('RESOLVED') ? (
              <Button
                label="Resolve"
                icon="checkmark-outline"
                disabled={!online}
                busy={acting === `RESOLVED-${item.id}`}
                onPress={() => void act(item, 'RESOLVED')}
              />
            ) : null}
            {next.includes('CLOSED') ? (
              <Button
                label="Close"
                icon="lock-closed-outline"
                tone="ghost"
                disabled={!online}
                busy={acting === `CLOSED-${item.id}`}
                onPress={() => void act(item, 'CLOSED')}
              />
            ) : null}
          </Card>
        );
      }}
    />
  );
}
