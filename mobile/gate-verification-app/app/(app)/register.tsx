import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useDuty } from '@/hooks/useDuty';
import { useOnline } from '@/hooks/useOnline';
import {
  getAppointments,
  getEntries,
  getStaffAccess,
  overlapsToday,
  readable,
  stamp,
  startOfToday,
  type AccessLog,
  type Appointment,
} from '@/services/register';
import type { VisitorEntry } from '@/services/verify';
import { colors } from '@/ui/theme';
import {
  Banner,
  Button,
  Card,
  Choice,
  Choices,
  Empty,
  Field,
  Screen,
  Section,
  StatusPill,
} from '@/ui/ui';
import type { IconName } from '@/ui/ui';

type Board = 'visits' | 'movement' | 'staff';
type VisitFilter = 'expected' | 'pending' | 'approved' | 'all';
type MoveFilter = 'today' | 'in' | 'out' | 'denied' | 'all';

export default function RegisterScreen() {
  const online = useOnline();
  const { site } = useDuty();
  const [board, setBoard] = useState<Board>('visits');
  const [visitFilter, setVisitFilter] = useState<VisitFilter>('expected');
  const [moveFilter, setMoveFilter] = useState<MoveFilter>('today');
  const [query, setQuery] = useState('');
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [entries, setEntries] = useState<VisitorEntry[]>([]);
  const [staff, setStaff] = useState<AccessLog[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!site?.id) return;
    if (!online) {
      setError('Connect to load the gate log.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const [visits, punches, access] = await Promise.all([
        getAppointments(site.id),
        getEntries(site.id),
        getStaffAccess(site.id, startOfToday().toISOString()).catch(() => []),
      ]);
      setAppointments(Array.isArray(visits) ? visits : []);
      setEntries(Array.isArray(punches) ? punches : []);
      setStaff(Array.isArray(access) ? access : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The log could not be loaded');
    } finally {
      setBusy(false);
    }
  }, [online, site?.id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const needle = query.trim().toLowerCase();
  const today = startOfToday().getTime();

  const visits = useMemo(() => {
    return appointments.filter((row) => {
      const expected =
        row.status === 'APPROVED' && overlapsToday(row.validFrom, row.validUntil);
      if (visitFilter === 'expected' && !expected) return false;
      if (visitFilter === 'pending' && row.status !== 'PENDING') return false;
      if (visitFilter === 'approved' && row.status !== 'APPROVED') return false;
      if (!needle) return true;
      return [row.visitorName, row.referenceNumber, row.hostName, row.purpose, row.vehiclePlate, row.companyName]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
  }, [appointments, needle, visitFilter]);

  const movement = useMemo(() => {
    return entries.filter((row) => {
      const when = new Date(row.recordedAt).getTime();
      const direction = (row.direction ?? 'IN').toUpperCase();
      const denied = String(row.result).startsWith('DENIED');
      if (moveFilter === 'today' && when < today) return false;
      if (moveFilter === 'in' && direction !== 'IN') return false;
      if (moveFilter === 'out' && direction !== 'OUT') return false;
      if (moveFilter === 'denied' && !denied) return false;
      if (!needle) return true;
      return [row.visitorName, row.result, row.denyReason]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
  }, [entries, moveFilter, needle, today]);

  const people = useMemo(() => {
    return staff.filter((row) => {
      if (!needle) return true;
      return [row.employeeName, row.employeeNumber, row.accessMethod, row.gateCode]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
  }, [needle, staff]);

  const expectedCount = appointments.filter(
    (row) => row.status === 'APPROVED' && overlapsToday(row.validFrom, row.validUntil),
  ).length;
  const onSite = entries.filter((row) => {
    const direction = (row.direction ?? '').toUpperCase();
    return direction === 'IN' && row.result === 'ALLOWED' && new Date(row.recordedAt).getTime() >= today;
  }).length;

  return (
    <Screen>
      <Section title="Today at this gate" icon="today-outline" />
      <View style={styles.stats}>
        <Stat label="Expected" value={expectedCount} icon="calendar-outline" />
        <Stat label="In today" value={onSite} icon="log-in-outline" />
        <Stat label="Staff" value={staff.length} icon="id-card-outline" />
      </View>

      <Section title="Find a person" icon="search-outline" />
      <Field
        icon="search-outline"
        value={query}
        onChangeText={setQuery}
        placeholder="Name, reference or plate"
        autoCorrect={false}
      />

      <Section title="Register" icon="reader-outline" />
      <Choices>
        <Choice icon="people-outline" label="Visits" active={board === 'visits'} onPress={() => setBoard('visits')} />
        <Choice icon="swap-horizontal-outline" label="Movement" active={board === 'movement'} onPress={() => setBoard('movement')} />
        <Choice icon="id-card-outline" label="Staff cards" active={board === 'staff'} onPress={() => setBoard('staff')} />
      </Choices>

      {board === 'visits' ? (
        <>
          <Section title="Visit window" icon="funnel-outline" />
          <Choices>
            <Choice icon="time-outline" label="Expected" active={visitFilter === 'expected'} onPress={() => setVisitFilter('expected')} />
            <Choice icon="hourglass-outline" label="Pending" active={visitFilter === 'pending'} onPress={() => setVisitFilter('pending')} />
            <Choice icon="checkmark-circle-outline" label="Approved" active={visitFilter === 'approved'} onPress={() => setVisitFilter('approved')} />
            <Choice icon="list-outline" label="All" active={visitFilter === 'all'} onPress={() => setVisitFilter('all')} />
          </Choices>
        </>
      ) : null}
      {board === 'movement' ? (
        <>
          <Section title="Movement" icon="funnel-outline" />
          <Choices>
            <Choice icon="today-outline" label="Today" active={moveFilter === 'today'} onPress={() => setMoveFilter('today')} />
            <Choice icon="log-in-outline" label="In" active={moveFilter === 'in'} onPress={() => setMoveFilter('in')} />
            <Choice icon="log-out-outline" label="Out" active={moveFilter === 'out'} onPress={() => setMoveFilter('out')} />
            <Choice icon="close-circle-outline" label="Denied" active={moveFilter === 'denied'} onPress={() => setMoveFilter('denied')} />
            <Choice icon="list-outline" label="All" active={moveFilter === 'all'} onPress={() => setMoveFilter('all')} />
          </Choices>
        </>
      ) : null}
      {board === 'staff' ? (
        <Section title="Staff on site" icon="id-card-outline" />
      ) : null}

      {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}

      {board === 'visits' && visits.length === 0 ? (
        <Empty
          icon="people-outline"
          title="No visits in this filter"
          body="Expected visits are approved appointments whose window includes today."
        />
      ) : null}
      {board === 'visits'
        ? visits.slice(0, 40).map((row) => (
            <Card key={row.id}>
              <View style={styles.cardTop}>
                <Text style={styles.name}>{row.visitorName}</Text>
                <StatusPill value={readable(row.status)} />
              </View>
              <Text style={styles.meta}>{row.referenceNumber}</Text>
              <Text style={styles.body}>
                {row.hostName ? `Host ${row.hostName}` : 'No host name'}
                {row.purpose ? ` · ${row.purpose}` : ''}
              </Text>
              <Text style={styles.meta}>
                {stamp(row.validFrom)} – {stamp(row.validUntil)}
              </Text>
              <View style={styles.tags}>
                {row.visitKind ? <Tag icon="pricetag-outline" text={readable(row.visitKind)} /> : null}
                {row.vehiclePlate ? <Tag icon="car-outline" text={row.vehiclePlate} /> : null}
                {row.idType ? <Tag icon="card-outline" text={readable(row.idType)} /> : null}
              </View>
            </Card>
          ))
        : null}

      {board === 'movement' && movement.length === 0 ? (
        <Empty
          icon="swap-horizontal-outline"
          title="No gate movement"
          body="Entry and exit punches for this site show up here."
        />
      ) : null}
      {board === 'movement'
        ? movement.slice(0, 40).map((row) => (
            <Card key={row.id}>
              <View style={styles.cardTop}>
                <Text style={styles.name}>{row.visitorName}</Text>
                <StatusPill value={readable(row.result)} />
              </View>
              <Text style={styles.body}>
                {(row.direction ?? 'IN').toUpperCase()} · {stamp(row.recordedAt)}
              </Text>
              {row.denyReason ? <Text style={styles.meta}>{row.denyReason}</Text> : null}
            </Card>
          ))
        : null}

      {board === 'staff' && people.length === 0 ? (
        <Empty
          icon="id-card-outline"
          title="No staff cards today"
          body="Customer employee check-ins at this site appear here. Parking permits stay on the parking desk."
        />
      ) : null}
      {board === 'staff'
        ? people.slice(0, 40).map((row) => (
            <Card key={row.id}>
              <View style={styles.cardTop}>
                <Text style={styles.name}>{row.employeeName ?? 'Employee'}</Text>
                <StatusPill value={readable(row.entryType)} />
              </View>
              <Text style={styles.body}>
                {row.employeeNumber ?? 'No number'} · {readable(row.accessMethod)}
              </Text>
              <Text style={styles.meta}>
                {stamp(row.recordedAt)}
                {row.gateCode ? ` · ${row.gateCode}` : ''}
              </Text>
            </Card>
          ))
        : null}

      <Button
        label="Refresh log"
        icon="refresh-outline"
        tone="ghost"
        busy={busy}
        disabled={!online || !site}
        onPress={() => void load()}
      />
    </Screen>
  );
}

function Stat({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: IconName;
}) {
  return (
    <View style={styles.stat}>
      <View style={styles.statIcon}>
        <Ionicons name={icon} size={16} color={colors.accentInk} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Tag({
  icon,
  text,
}: {
  icon: 'pricetag-outline' | 'car-outline' | 'card-outline';
  text: string;
}) {
  return (
    <View style={styles.tag}>
      <Ionicons name={icon} size={12} color={colors.accentInk} />
      <Text style={styles.tagText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: 8 },
  stat: {
    flex: 1,
    backgroundColor: colors.paper,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    gap: 4,
  },
  statIcon: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: '#DCF2E9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: { color: colors.ink, fontSize: 20, fontWeight: '800' },
  statLabel: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  name: { color: colors.ink, fontSize: 16, fontWeight: '700', flex: 1 },
  body: { color: colors.ink, fontSize: 13, lineHeight: 18 },
  meta: { color: colors.muted, fontSize: 12 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E7F6F1',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  tagText: { color: colors.accentInk, fontSize: 11, fontWeight: '700' },
});
