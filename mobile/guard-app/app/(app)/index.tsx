import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Link, useFocusEffect } from 'expo-router';
import { geofenceCopy } from '@/lib/geo';
import { EmployeeOverview } from '@/ui/employee-overview';
import { Section, Button, Card, IconBadge, Screen } from '@/ui/ui';
import { colors } from '@/ui/theme';
import { useAuth } from '@/hooks/useAuth';
import { useOnline } from '@/hooks/useOnline';
import { countPending } from '@/offline/outbox';
import { enqueueDemoClockIn, formatGpsLabel } from '@/services/clock-in';
import { enqueueDemoClockOut } from '@/services/clock-out';
import { startDutyPing, stopDutyPing } from '@/services/duty-ping';
import { getMyDuty, type GuardDuty } from '@/services/duty';
import { getOpenAttendanceId } from '@/services/duty-state';
import { type FieldGps } from '@/services/location';
import { flushOutbox, outcomeCopy } from '@/services/sync';

function formatShift(duty: GuardDuty | null): string {
  if (!duty?.shift) return 'No shift assigned';
  const start = new Date(duty.shift.startAt);
  const end = new Date(duty.shift.endAt);
  const when = Number.isNaN(start.getTime())
    ? duty.shift.name
    : `${duty.shift.name} · ${start.toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      })}–${end.toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      })}`;
  return duty.shift.supervisorName
    ? `${when} · Supervisor ${duty.shift.supervisorName}`
    : when;
}

export default function HomeScreen() {
  const { user } = useAuth();
  const online = useOnline();
  const [pending, setPending] = useState<number | null>(null);
  const [duty, setDuty] = useState<GuardDuty | null>(null);
  const [openAttendanceId, setOpenAttendanceIdState] = useState<string | null>(
    null,
  );
  const [attendanceReady, setAttendanceReady] = useState(false);
  const [lastGps, setLastGps] = useState<FieldGps | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // LINDO — last pre-submit geofence verdict, shown above the punch button.
  const [fenceNote, setFenceNote] = useState<{
    text: string;
    tone: 'ok' | 'warn' | 'info';
  } | null>(null);

  const refresh = useCallback(async () => {
    await Promise.all([
      countPending()
        .then(setPending)
        .catch(() => setPending(null)),
      getOpenAttendanceId()
        .then((id) => {
          setOpenAttendanceIdState(id);
          setAttendanceReady(true);
        })
        .catch(() => setAttendanceReady(false)),
      getMyDuty(true)
        .then(setDuty)
        .catch(() => setDuty(null)),
    ]);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  async function onClockIn() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const { gps, geofence } = await enqueueDemoClockIn();
      setLastGps(gps);
      setFenceNote(geofenceCopy(geofence, duty?.site?.name));
      const copy = outcomeCopy(
        'Clock-in sent to the office.',
        'Clock-in saved on this phone. Send it from More → Sync.',
        formatGpsLabel(gps),
        await flushOutbox(),
      );
      setMessage(copy.message);
      setError(copy.error);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Clock-in failed');
    } finally {
      setBusy(false);
    }
  }

  async function onClockOut() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const { gps, geofence } = await enqueueDemoClockOut();
      setLastGps(gps);
      setFenceNote(geofenceCopy(geofence, duty?.site?.name));
      const copy = outcomeCopy(
        'Clock-out sent to the office.',
        'Clock-out saved on this phone. Send it from More → Sync.',
        formatGpsLabel(gps),
        await flushOutbox(),
      );
      setMessage(copy.message);
      setError(copy.error);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Clock-out failed');
    } finally {
      setBusy(false);
    }
  }

  const onPost = Boolean(openAttendanceId);

  // LINDO — while on duty the app queues a location ping every 15 minutes.
  useEffect(() => {
    if (!onPost) {
      stopDutyPing();
      return;
    }
    startDutyPing();
    return () => stopDutyPing();
  }, [onPost]);

  return (
    <Screen>
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.heroText}>
            <Text style={[styles.kicker, { color: colors.accent }]}>
              {new Date().toLocaleDateString('en-GB', {
                weekday: 'long',
                day: 'numeric',
                month: 'short',
              })}
            </Text>
            <Text style={styles.hello}>
              {duty?.site?.name || duty?.note || 'Your duty post'}
            </Text>
            <Text style={styles.meta}>
              {duty ? formatShift(duty) : 'Assignment details unavailable'}
            </Text>
          </View>
          <View style={styles.shield}>
            <Ionicons name="business-outline" size={24} color={colors.accent} />
          </View>
        </View>
        <View style={styles.pills}>
          <View style={[styles.pill, online ? styles.pillOn : styles.pillOff]}>
            <Ionicons
              name={online ? 'wifi' : 'cloud-offline-outline'}
              size={13}
              color={online ? '#D8F5E4' : '#F8D0D0'}
            />
            <Text style={styles.pillText}>{online ? 'Online' : 'Offline'}</Text>
          </View>
          <View style={styles.pill}>
            <Ionicons
              name="cloud-upload-outline"
              size={13}
              color={colors.accent}
            />
            <Text style={styles.pillText}>
              {pending === null ? 'Checking queue…' : pending + ' to sync'}
            </Text>
          </View>
          {duty?.post ? (
            <View style={styles.pill}>
              <Ionicons
                name="location-outline"
                size={13}
                color={colors.accent}
              />
              <Text style={styles.pillText}>
                Post {duty.post.code} · {duty.post.name}
              </Text>
            </View>
          ) : null}
          <View style={[styles.pill, onPost ? styles.pillOn : undefined]}>
            <Ionicons
              name={onPost ? 'radio-button-on' : 'radio-button-off'}
              size={13}
              color={onPost ? '#D8F5E4' : colors.accent}
            />
            <Text style={styles.pillText}>
              {attendanceReady
                ? onPost
                  ? 'On post'
                  : 'Off post'
                : 'Checking duty…'}
            </Text>
          </View>
        </View>
      </View>

      <Section title="Shift attendance" icon="time-outline" />
      <Card>
        <View style={styles.siteRow}>
          <IconBadge name="person-outline" />
          <View style={styles.flex}>
            <Text style={styles.siteName}>{user?.fullName ?? 'Guard'}</Text>
            <Text style={styles.quiet}>
              {[duty?.employeeNumber ?? user?.email, duty?.site?.code]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
        </View>
        <View style={styles.fact}>
          <Ionicons
            name="navigate-outline"
            size={16}
            color={colors.accentInk}
          />
          <Text style={styles.factText}>
            {lastGps
              ? formatGpsLabel(lastGps)
              : 'Location is captured when you clock in.'}
          </Text>
        </View>
        <Button
          label={onPost ? 'Clock out' : 'Clock in'}
          icon={onPost ? 'log-out-outline' : 'log-in-outline'}
          busy={busy}
          disabled={!attendanceReady}
          onPress={() => void (onPost ? onClockOut() : onClockIn())}
        />
      </Card>

      {fenceNote ? (
        <View
          style={
            fenceNote.tone === 'ok'
              ? styles.noteOk
              : fenceNote.tone === 'warn'
                ? styles.noteBad
                : styles.noteInfo
          }
        >
          <Ionicons
            name={
              fenceNote.tone === 'ok'
                ? 'shield-checkmark'
                : 'navigate-circle-outline'
            }
            size={18}
            color={
              fenceNote.tone === 'ok'
                ? colors.ok
                : fenceNote.tone === 'warn'
                  ? colors.danger
                  : colors.warn
            }
          />
          <Text
            style={
              fenceNote.tone === 'ok'
                ? styles.noteOkText
                : fenceNote.tone === 'warn'
                  ? styles.noteBadText
                  : styles.noteInfoText
            }
          >
            {fenceNote.text}
          </Text>
        </View>
      ) : null}
      {message ? (
        <View style={styles.noteOk}>
          <Ionicons name="checkmark-circle" size={18} color={colors.ok} />
          <Text style={styles.noteOkText}>{message}</Text>
        </View>
      ) : null}
      {error ? (
        <View style={styles.noteBad}>
          <Ionicons name="alert-circle" size={18} color={colors.danger} />
          <Text style={styles.noteBadText}>{error}</Text>
        </View>
      ) : null}

      <Link href="/(app)/emergency" asChild>
        <Pressable style={styles.emergency}>
          <Ionicons name="warning" size={18} color="#FFFFFF" />
          <Text style={styles.emergencyText}>
            Emergency — alert your supervisor
          </Text>
        </Pressable>
      </Link>
      <EmployeeOverview />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.navy,
    borderRadius: 22,
    padding: 16,
    gap: 14,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  shield: {
    width: 52,
    height: 52,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.navySoft,
  },
  heroText: { flex: 1 },
  hello: { color: colors.cream, fontSize: 28, fontWeight: '700' },
  meta: { color: '#C5D0DC', marginTop: 2, fontSize: 13 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  pillOn: { backgroundColor: 'rgba(27,107,58,0.45)' },
  pillOff: { backgroundColor: 'rgba(155,44,44,0.4)' },
  pillText: { color: colors.cream, fontSize: 12, fontWeight: '700' },
  siteRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  flex: { flex: 1 },
  kicker: {
    color: colors.accentInk,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  siteName: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: '700',
    marginTop: 2,
  },
  quiet: { color: colors.muted, fontSize: 13, marginTop: 2 },
  fact: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  factText: { flex: 1, color: colors.ink, fontSize: 13, lineHeight: 18 },
  noteOk: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: colors.okBg,
    borderRadius: 14,
    padding: 12,
  },
  noteOkText: { flex: 1, color: colors.ok, fontSize: 13, lineHeight: 18 },
  noteBad: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: colors.dangerBg,
    borderRadius: 14,
    padding: 12,
  },
  noteBadText: { flex: 1, color: colors.danger, fontSize: 13, lineHeight: 18 },
  noteInfo: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: colors.warnBg,
    borderRadius: 14,
    padding: 12,
  },
  noteInfoText: { flex: 1, color: colors.warn, fontSize: 13, lineHeight: 18 },
  emergency: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: '#9B1C1C',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emergencyText: { color: '#FFFFFF', fontWeight: '700' },
});
