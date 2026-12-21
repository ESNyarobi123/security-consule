import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useOnline } from '@/hooks/useOnline';
import { useSiteDuty } from '@/hooks/useSiteDuty';
import { guardNameMap, listGuards } from '@/services/guards';
import {
  confirmAssignment,
  listDeployments,
  listOffGuards,
  listShifts,
  replaceAssignment,
  type Shift,
  type ShiftAssignment,
} from '@/services/operations';
import { colors } from '@/ui/theme';
import { Banner, Button, Card, Empty, Section, StatusPill } from '@/ui/ui';

type Row = { shift: Shift; assignment: ShiftAssignment };

export default function ShiftsScreen() {
  const online = useOnline();
  const { site } = useSiteDuty();
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [replacements, setReplacements] = useState<string[]>([]);
  const [pickFor, setPickFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!site?.id) return;
    setBusy(true);
    setError(null);
    try {
      const [list, guards, deployments, relief] = await Promise.all([
        listShifts(site.id),
        listGuards().catch(() => []),
        listDeployments().catch(() => []),
        listOffGuards(site.id).catch(() => []),
      ]);
      setShifts(list);
      setNames(guardNameMap(guards));
      setReplacements(
        [...new Set([...relief, ...deployments
          .filter((d) => d.siteId === site.id && d.status === 'ACTIVE')
          .map((d) => d.guardId)])],
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load shifts');
    } finally {
      setBusy(false);
    }
  }, [site?.id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const rows: Row[] = useMemo(
    () =>
      shifts.flatMap((shift) =>
        (shift.assignments ?? []).filter(a => a.guardId && a.status !== 'REPLACED').map((assignment) => ({ shift, assignment })),
      ),
    [shifts],
  );

  async function onConfirm(shiftId: string, assignmentId: string) {
    if (!online) return;
    setActing(`c-${assignmentId}`);
    setError(null);
    try {
      await confirmAssignment(shiftId, assignmentId);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Confirm failed');
    } finally {
      setActing(null);
    }
  }

  async function onReplace(
    shiftId: string,
    assignmentId: string,
    replacementGuardId: string,
  ) {
    if (!online) return;
    setActing(`r-${assignmentId}`);
    setError(null);
    try {
      const shift = shifts.find(row => row.id === shiftId);
      if (!shift) throw new Error('Refresh the roster before transferring');
      await replaceAssignment(shiftId, assignmentId, replacementGuardId, new Date(shift.startAt).getTimezoneOffset());
      setPickFor(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Replace failed');
    } finally {
      setActing(null);
    }
  }

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 28 }}
      data={rows}
      keyExtractor={(item) => item.assignment.id}
      refreshControl={
        <RefreshControl refreshing={busy} onRefresh={() => void load()} tintColor={colors.navy} />
      }
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          <Banner
            icon="swap-horizontal-outline"
            text="Confirm the assigned guard is on post, or replace them with a deployed guard or registered off guard at this site. A guard cannot confirm or replace themselves."
          />
          {!online ? (
            <Banner tone="warn" icon="cloud-offline-outline" text="Offline — confirm and replace are closed." />
          ) : null}
          {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}
          <Section title="Site assignments" icon="calendar-outline" />
          {busy && rows.length === 0 ? <ActivityIndicator color={colors.navy} /> : null}
        </View>
      }
      ListEmptyComponent={
        busy ? null : (
          <Card>
            <Empty icon="calendar-outline" title="No assignments at this site" />
          </Card>
        )
      }
      renderItem={({ item }) => {
        const assignment = item.assignment;
        const label =
          names[assignment.guardId] ||
          assignment.employeeNumber ||
          assignment.guardId.slice(0, 8);
        const active =
          ['SCHEDULED', 'ACTIVE'].includes(item.shift.status) &&
          (assignment.status === 'ASSIGNED' || assignment.status === 'CONFIRMED');
        const others = replacements.filter(id => !item.shift.assignments?.some(a => a.guardId === id && a.status !== 'REPLACED'));
        return (
          <Card>
            <Text style={{ color: colors.accentInk, fontSize: 12, fontWeight: '700' }}>
              {item.shift.name}
            </Text>
            <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>{label}</Text>
            <StatusPill value={assignment.status} />
            <Text style={{ color: colors.muted, fontSize: 13 }}>
              {new Date(item.shift.startAt).toLocaleString()}
            </Text>
            {active && assignment.status === 'ASSIGNED' ? (
              <Button
                label="Confirm on post"
                icon="checkmark-outline"
                disabled={!online}
                busy={acting === `c-${assignment.id}`}
                onPress={() => void onConfirm(item.shift.id, assignment.id)}
              />
            ) : null}
            {active ? (
              <Button
                label={pickFor === assignment.id ? 'Hide replacements' : 'Replace'}
                icon="swap-horizontal-outline"
                tone="ghost"
                disabled={!online}
                busy={acting === `r-${assignment.id}`}
                onPress={() =>
                  setPickFor(pickFor === assignment.id ? null : assignment.id)
                }
              />
            ) : null}
            {pickFor === assignment.id && others.length === 0 ? (
              <Text style={{ color: colors.muted, fontSize: 13 }}>
                No other deployed or off guard at this site.
              </Text>
            ) : null}
            {pickFor === assignment.id
              ? others.map((guardId) => (
                  <Pressable
                    key={guardId}
                    onPress={() =>
                      void onReplace(item.shift.id, assignment.id, guardId)
                    }
                    style={{
                      borderRadius: 14,
                      backgroundColor: '#E7F6F1',
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                    }}
                  >
                    <Text style={{ color: colors.accentInk, fontWeight: '700' }}>
                      Use {names[guardId] ?? guardId.slice(0, 8)}
                    </Text>
                  </Pressable>
                ))
              : null}
          </Card>
        );
      }}
    />
  );
}
