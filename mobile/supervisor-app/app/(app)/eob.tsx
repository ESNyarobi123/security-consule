import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { useOnline } from '@/hooks/useOnline';
import { useSiteDuty } from '@/hooks/useSiteDuty';
import {
  approveEob,
  createHandoverNote,
  createInspection,
  listEob,
  type EobEntry,
} from '@/services/eob';
import { colors } from '@/ui/theme';
import { Banner, Button, Card, Empty, Field, Section, StatusPill } from '@/ui/ui';

export default function EobScreen() {
  const online = useOnline();
  const { user } = useAuth();
  const { site } = useSiteDuty();
  const [rows, setRows] = useState<EobEntry[]>([]);
  const [inspectNote, setInspectNote] = useState('');
  const [handoverNote, setHandoverNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!site?.id) return;
    setBusy(true);
    setError(null);
    try {
      const entries = await listEob(site.id);
      const current = entries.filter((e) => e.isCurrent !== false);
      const sorted = [...current].sort((a, b) => {
        const ta = new Date(a.recordedAt || a.occurredAt || a.createdAt || 0).getTime();
        const tb = new Date(b.recordedAt || b.occurredAt || b.createdAt || 0).getTime();
        return tb - ta;
      });
      setRows(sorted.slice(0, 40));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load EOB');
    } finally {
      setBusy(false);
    }
  }, [site?.id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function onInspect() {
    if (!online || !site?.id) return;
    if (inspectNote.trim().length < 10) {
      setError('Inspection note must be at least 10 characters');
      return;
    }
    setActing('inspect');
    setError(null);
    try {
      await createInspection(site.id, inspectNote.trim());
      setInspectNote('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Inspection failed');
    } finally {
      setActing(null);
    }
  }

  async function onHandover() {
    if (!online || !site?.id) return;
    if (handoverNote.trim().length < 10) {
      setError('Shift report must be at least 10 characters');
      return;
    }
    setActing('handover');
    setError(null);
    try {
      await createHandoverNote(site.id, handoverNote.trim());
      setHandoverNote('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Shift report failed');
    } finally {
      setActing(null);
    }
  }

  async function onApprove(id: string) {
    if (!online) return;
    setActing(id);
    setError(null);
    try {
      await approveEob(id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approve failed');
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
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={busy} onRefresh={() => void load()} tintColor={colors.navy} />
      }
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          <Banner
            icon="book-outline"
            text="An inspection is a supervisor comment. A shift report is a handover note. The officer who wrote it cannot approve it."
          />
          {!online ? (
            <Banner tone="warn" icon="cloud-offline-outline" text="Offline — writing and approval are closed." />
          ) : null}
          {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}
          <Section title="Site inspection" icon="search-outline" />
          <Field
            icon="create-outline"
            placeholder="What you found (at least 10 characters)"
            value={inspectNote}
            onChangeText={setInspectNote}
            multiline
            style={{ minHeight: 72, textAlignVertical: 'top' }}
          />
          <Button
            label="Record inspection"
            icon="checkmark-outline"
            disabled={!online}
            busy={acting === 'inspect'}
            onPress={() => void onInspect()}
          />
          <Section title="Shift report" icon="swap-horizontal-outline" />
          <Field
            icon="document-text-outline"
            placeholder="Handover for the next shift (at least 10 characters)"
            value={handoverNote}
            onChangeText={setHandoverNote}
            multiline
            style={{ minHeight: 72, textAlignVertical: 'top' }}
          />
          <Button
            label="Submit shift report"
            icon="send-outline"
            tone="navy"
            disabled={!online}
            busy={acting === 'handover'}
            onPress={() => void onHandover()}
          />
          <Section title="Recent entries" icon="list-outline" />
          {busy && rows.length === 0 ? <ActivityIndicator color={colors.navy} /> : null}
        </View>
      }
      ListEmptyComponent={
        busy ? null : (
          <Card>
            <Empty icon="book-outline" title="No entries for this site" />
          </Card>
        )
      }
      renderItem={({ item }) => {
        const when = item.recordedAt || item.occurredAt || item.createdAt;
        const pending = !item.approvedBy;
        const selfRecorder = Boolean(item.officerId && item.officerId === user?.id);
        return (
          <Card>
            <StatusPill value={pending ? 'Pending approval' : 'Approved'} />
            <Text style={{ color: colors.accentInk, fontSize: 12, fontWeight: '700' }}>
              {item.category.split('_').join(' ')}
            </Text>
            <Text style={{ color: colors.ink, fontSize: 15, lineHeight: 21 }}>
              {item.description}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 12 }}>
              {item.officerName || 'Officer'}
              {pending ? '' : ` · ${item.approvedByName ?? 'approved'}`}
              {when ? ` · ${new Date(when).toLocaleString()}` : ''}
            </Text>
            {pending && !selfRecorder ? (
              <Button
                label="Approve report"
                icon="checkmark-done-outline"
                disabled={!online}
                busy={acting === item.id}
                onPress={() => void onApprove(item.id)}
              />
            ) : null}
            {pending && selfRecorder ? (
              <Text style={{ color: colors.muted, fontSize: 12 }}>
                Waiting for another officer to approve this.
              </Text>
            ) : null}
          </Card>
        );
      }}
    />
  );
}
