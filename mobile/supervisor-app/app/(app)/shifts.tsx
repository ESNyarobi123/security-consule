import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useOnline } from '@/hooks/useOnline';
import { useSiteDuty } from '@/hooks/useSiteDuty';
import { guardNameMap, listGuards } from '@/services/guards';
import { siteLabel } from '@/services/sites';
import {
  confirmAssignment,
  listDeployments,
  listOffGuards,
  listShifts,
  replaceAssignment,
  type Deployment,
  type Shift,
  type ShiftAssignment,
} from '@/services/operations';
import { colors } from '@/ui/theme';
import { Banner, Button, Card, Empty, Section, StatusPill } from '@/ui/ui';

type Row = {
  shift: Shift;
  assignment: ShiftAssignment;
  siteLabel: string;
};

export default function ShiftsScreen() {
  const online = useOnline();
  const { sites } = useSiteDuty();
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  /** Site id → registered off (relief) guard ids for that site. */
  const [relief, setRelief] = useState<Record<string, string[]>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [pickFor, setPickFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      // No siteId — shifts and deployments come back for every assigned site.
      const [list, guards, deploys] = await Promise.all([
        listShifts(),
        listGuards().catch(() => []),
        listDeployments().catch(() => []),
      ]);
      setShifts(list);
      setNames(guardNameMap(guards));
      setDeployments(deploys);
      // Relief (off guards) is per site — fetch it for each site on the roster.
      const siteIds = [...new Set(list.map((shift) => shift.siteId))];
      const reliefLists = await Promise.all(
        siteIds.map((id) => listOffGuards(id).catch(() => [] as string[])),
      );
      const reliefMap: Record<string, string[]> = {};
      siteIds.forEach((id, index) => {
        reliefMap[id] = reliefLists[index];
      });
      setRelief(reliefMap);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load shifts');
    } finally {
      setBusy(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const rows: Row[] = useMemo(
    () =>
      shifts
        .flatMap((shift) =>
          (shift.assignments ?? [])
            .filter((a) => a.guardId && a.status !== 'REPLACED')
            .map((assignment) => ({
              shift,
              assignment,
              siteLabel: siteLabel(sites.find((s) => s.id === shift.siteId), shift.siteId),
            })),
        )
        .sort((a, b) => {
          if (a.siteLabel !== b.siteLabel) return a.siteLabel.localeCompare(b.siteLabel);
          return new Date(a.shift.startAt).getTime() - new Date(b.shift.startAt).getTime();
        }),
    [shifts, sites],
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
      const shift = shifts.find((row) => row.id === shiftId);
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
            text="Confirm who is on post, or send a replacement, at any of your sites. A replacement must be deployed or registered as an off guard at that site."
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
            <Empty icon="calendar-outline" title="No assignments at your sites" />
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
        // Candidates are per site: active deployments plus registered off
        // guards at this shift's site (the server rejects anyone else).
        const candidates = [
          ...new Set([
            ...(relief[item.shift.siteId] ?? []),
            ...deployments
              .filter(
                (d) => d.siteId === item.shift.siteId && d.status === 'ACTIVE',
              )
              .map((d) => d.guardId),
          ]),
        ];
        const others = candidates.filter(
          (id) =>
            id !== assignment.guardId &&
            !item.shift.assignments?.some(
              (a) => a.guardId === id && a.status !== 'REPLACED',
            ),
        );
        return (
          <Card>
            <Text style={{ color: colors.accentInk, fontSize: 12, fontWeight: '700' }}>
              {item.siteLabel}
            </Text>
            <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>{label}</Text>
            <StatusPill value={assignment.status} />
            <Text style={{ color: colors.muted, fontSize: 13 }}>
              {item.shift.name} · {new Date(item.shift.startAt).toLocaleString()}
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
