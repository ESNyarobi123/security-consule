import { useCallback } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { useDuty } from '@/hooks/useDuty';
import { useOnline } from '@/hooks/useOnline';
import { colors } from '@/ui/theme';
import {
  Banner,
  Button,
  Card,
  Choice,
  Choices,
  Empty,
  IconBadge,
  Screen,
  Section,
} from '@/ui/ui';

export default function HomeScreen() {
  const { user } = useAuth();
  const online = useOnline();
  const {
    ready,
    sites,
    site,
    gates,
    selectedGate,
    error,
    selectSite,
    selectGate,
    refresh,
  } = useDuty();

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  return (
    <Screen>
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.heroText}>
            <Text style={styles.kicker}>
              {new Date().toLocaleDateString('en-GB', {
                weekday: 'long',
                day: 'numeric',
                month: 'short',
              })}
            </Text>
            <Text style={styles.hello}>
              {site?.name ?? (ready ? 'Your gate' : 'Loading site…')}
            </Text>
            <Text style={styles.meta}>
              {user?.fullName ?? 'Gate officer'}
              {site?.code ? ` · ${site.code}` : ''}
            </Text>
          </View>
          <View style={styles.shield}>
            <Ionicons name="scan-outline" size={24} color={colors.accent} />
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
          <View style={[styles.pill, selectedGate ? styles.pillOn : undefined]}>
            <Ionicons name="scan-outline" size={13} color={colors.accent} />
            <Text style={styles.pillText}>
              {selectedGate
                ? selectedGate.name || selectedGate.code
                : 'No gate'}
            </Text>
          </View>
        </View>
      </View>

      <Section title="Your post" icon="business-outline" />
      <Card>
        <View style={styles.siteRow}>
          <IconBadge name="person-outline" />
          <View style={{ flex: 1 }}>
            <Text style={styles.siteName}>
              {user?.fullName ?? 'Gate officer'}
            </Text>
            <Text style={styles.siteCode}>
              {site
                ? `${site.name} · ${site.code}`
                : ready
                  ? 'No site assigned'
                  : 'Loading site…'}
            </Text>
          </View>
        </View>
      </Card>

      {sites.length > 1 ? (
        <>
          <Section title="Duty site" icon="map-outline" />
          <Choices>
            {sites.map((row) => (
              <Choice
                key={row.id}
                icon="business-outline"
                label={row.name ? `${row.code} · ${row.name}` : row.code}
                active={site?.id === row.id}
                onPress={() => void selectSite(row)}
              />
            ))}
          </Choices>
        </>
      ) : null}

      <Section title="This gate" icon="trail-sign-outline" />
      {!ready ? (
        <ActivityIndicator color={colors.navy} />
      ) : gates.length === 0 ? (
        <Empty
          icon="trail-sign-outline"
          title="No active gate"
          body={
            site
              ? `Ask Branch Ops to add a gate at ${site.name}.`
              : 'Ask Branch Ops to add a gate for this site.'
          }
        />
      ) : (
        <Choices>
          {gates.map((gate) => (
            <Choice
              key={gate.id}
              icon="scan-outline"
              label={gate.name ? `${gate.code} · ${gate.name}` : gate.code}
              active={selectedGate?.id === gate.id}
              onPress={() => void selectGate(gate)}
            />
          ))}
        </Choices>
      )}

      {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}
      {!online ? (
        <Banner
          tone="warn"
          icon="cloud-offline-outline"
          text="Verification needs a live connection. The code is checked with the office, not stored on this phone."
        />
      ) : null}

      <Button
        label="Check a visitor in"
        icon="log-in-outline"
        disabled={!selectedGate || !online}
        onPress={() => router.push('/(app)/verify')}
      />
      <Button
        label="Record a visitor exit"
        icon="log-out-outline"
        tone="navy"
        disabled={!selectedGate || !online}
        onPress={() =>
          router.push({ pathname: '/(app)/verify', params: { mode: 'exit' } })
        }
      />
      <Button
        label="Open today's log"
        icon="reader-outline"
        tone="ghost"
        onPress={() => router.push('/(app)/register')}
      />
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
  heroText: { flex: 1 },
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
  kicker: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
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
  siteRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  siteName: { color: colors.ink, fontSize: 18, fontWeight: '700' },
  siteCode: { color: colors.muted, fontSize: 13, marginTop: 2 },
});
