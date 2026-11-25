import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '@/services/api';
import { money, services, type Service } from '@/services/employee';
import { useOnline } from '@/hooks/useOnline';
import { colors } from './theme';
import { MenuRow } from './shell';
import { Section } from './ui';

export function openService(section: Service) {
  router.push({ pathname: '/(app)/employee', params: { section } });
}

const metrics = [
  {
    service: 'leave',
    label: 'Leave remaining',
    value: async () =>
      (
        await apiRequest<{ remainingDays: number }[]>('/ess/leave/balance')
      ).reduce((n, r) => n + r.remainingDays, 0) + ' days',
  },
  {
    service: 'loans',
    label: 'Loan balance',
    value: async () =>
      money(
        (await apiRequest<{ outstandingBalance: number }>('/ess/loans/balance'))
          .outstandingBalance,
      ),
  },
  {
    service: 'requests',
    label: 'Open requests',
    value: async () =>
      String(
        (await apiRequest<{ status: string }[]>('/ess/requests')).filter((r) =>
          /pending|approval/i.test(r.status),
        ).length,
      ),
  },
  {
    service: 'approvals',
    label: 'Waiting on me',
    value: async () =>
      String(
        (
          await apiRequest<{ mine: boolean; status: string }[]>(
            '/ess/approvals',
          )
        ).filter((r) => !r.mine && r.status === 'PENDING').length,
      ),
  },
] as const;

export function EmployeeOverview() {
  const online = useOnline();
  const [values, setValues] = useState<string[]>([]);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setValues([]);
      if (online)
        void Promise.all(
          metrics.map((m) => m.value().catch(() => 'Unavailable')),
        ).then((items) => {
          if (active) setValues(items);
        });
      return () => {
        active = false;
      };
    }, [online]),
  );
  return (
    <>
      <Section icon="briefcase-outline" title="Employee overview" />
      <View style={styles.grid}>
        {metrics.map((metric, i) => (
          <Pressable
            accessibilityRole="button"
            key={metric.service}
            style={({ pressed }) => [styles.tile, pressed && { opacity: 0.78 }]}
            onPress={() => openService(metric.service)}
          >
            <View style={styles.tileTop}>
              <Ionicons
                name={services[metric.service].icon}
                size={20}
                color={colors.accentInk}
              />
              <Ionicons name="arrow-forward" size={14} color={colors.muted} />
            </View>
            <Text style={styles.value}>
              {online ? (values[i] ?? '…') : 'Offline'}
            </Text>
            <Text style={styles.label}>{metric.label}</Text>
          </Pressable>
        ))}
      </View>
      <MenuRow
        title="All tools and services"
        icon="apps-outline"
        onPress={() => router.navigate('/(app)/more')}
      />
    </>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexGrow: 1,
    flexBasis: '46%',
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 14,
    gap: 4,
  },
  tileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  value: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  label: { color: colors.muted, fontSize: 13 },
});
