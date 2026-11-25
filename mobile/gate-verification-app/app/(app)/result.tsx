import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Screen } from '@/ui/ui';

export default function ResultScreen() {
  const params = useLocalSearchParams<{
    allowed?: string;
    exited?: string;
    result?: string;
    visitorName?: string;
    denyReason?: string;
    alerted?: string;
    hostNotified?: string;
    direction?: string;
    idType?: string;
    idNumber?: string;
  }>();

  const allowed = params.allowed === '1';
  const exited = params.exited === '1';
  const result = params.result ?? (allowed ? 'ALLOWED' : 'DENIED');
  const visitorName = params.visitorName?.trim() || 'Visitor';
  const denyReason = params.denyReason?.trim();
  const alerted = params.alerted === '1';
  const hostNotified = params.hostNotified === '1';
  const direction = (params.direction ?? (exited ? 'OUT' : 'IN')).toUpperCase();
  const idType = params.idType?.trim();
  const idNumber = params.idNumber?.trim();
  const idLabel =
    idType && idNumber ? `${idType.replace(/_/g, ' ')} · ${idNumber}` : null;

  const tone = allowed ? (exited ? 'exit' : 'allow') : 'deny';
  const palette = {
    allow: { bg: '#1B6B3A', icon: 'checkmark-circle' as const, title: 'ALLOWED' },
    exit: { bg: '#17685C', icon: 'log-out' as const, title: 'EXITED' },
    deny: { bg: '#8B1E1E', icon: 'close-circle' as const, title: 'DENIED' },
  }[tone];

  return (
    <Screen>
      <View style={[styles.verdict, { backgroundColor: palette.bg }]}>
        <Ionicons name={palette.icon} size={54} color="#FFFFFF" />
        <Text style={styles.title}>{palette.title}</Text>
        <Text style={styles.code}>
          {result}
          {allowed ? ` · ${direction}` : ''}
        </Text>
        <Text style={styles.name}>{visitorName}</Text>
        {allowed && idLabel ? <Text style={styles.note}>{idLabel}</Text> : null}
        {allowed && exited ? (
          <Text style={styles.note}>Visit completed. Exit is on the record.</Text>
        ) : null}
        {!allowed && denyReason ? (
          <Text style={styles.note}>{denyReason}</Text>
        ) : null}
        {!allowed && alerted ? (
          <Text style={styles.note}>
            The office was alerted. A supervisor can see this denial.
          </Text>
        ) : null}
        {!allowed && hostNotified ? (
          <Text style={styles.note}>The host was notified.</Text>
        ) : null}
      </View>

      <Button
        label="Next visitor"
        icon="scan-outline"
        onPress={() =>
          router.replace({
            pathname: '/(app)/verify',
            params: exited ? { mode: 'exit' } : {},
          })
        }
      />
      <Button
        label="Back to duty"
        icon="shield-checkmark-outline"
        tone="ghost"
        onPress={() => router.replace('/(app)')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  verdict: {
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  code: { color: 'rgba(255,255,255,0.85)', fontSize: 14, fontWeight: '700' },
  name: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 8,
  },
  note: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
});
