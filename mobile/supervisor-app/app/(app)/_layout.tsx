import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '@/hooks/useAuth';
import { SiteDutyProvider, useSiteDuty } from '@/hooks/useSiteDuty';
import { colors } from '@/ui/theme';
import {
  isHiddenScreen,
  SupervisorHeader,
  SupervisorTabBar,
} from '@/ui/shell';

export default function AppLayout() {
  const { ready, token, user } = useAuth();

  if (!ready) {
    return (
      <View style={styles.boot}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (!token) return <Redirect href="/login" />;
  if (user?.mustChangePassword) return <Redirect href="/change-password" />;

  return (
    <SiteDutyProvider>
      <SupervisorTabs />
    </SiteDutyProvider>
  );
}

function SupervisorTabs() {
  const { user } = useAuth();
  const { site } = useSiteDuty();
  const detail = site?.code ?? user?.fullName ?? null;

  return (
    <Tabs
      screenOptions={({ route }) => ({
        title: TITLES[route.name] ?? route.name,
        header: ({ options }) => (
          <SupervisorHeader
            title={String(options.title ?? route.name)}
            showBack={isHiddenScreen(route.name)}
            detail={isHiddenScreen(route.name) ? null : detail}
          />
        ),
        sceneStyle: { backgroundColor: colors.canvas },
      })}
      tabBar={(props) => (
        <SupervisorTabBar state={props.state} navigation={props.navigation} />
      )}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="attendance" />
      <Tabs.Screen name="alerts" />
      <Tabs.Screen name="patrols" />
      <Tabs.Screen name="more" />
      <Tabs.Screen name="shifts" options={{ href: null }} />
      <Tabs.Screen name="eob" options={{ href: null }} />
      <Tabs.Screen name="alertness" options={{ href: null }} />
      <Tabs.Screen name="incidents" options={{ href: null }} />
      <Tabs.Screen name="supervise" options={{ href: null }} />
      <Tabs.Screen name="geofence" options={{ href: null }} />
    </Tabs>
  );
}

const TITLES: Record<string, string> = {
  index: 'Board',
  attendance: 'Duty',
  alerts: 'Alerts',
  patrols: 'Patrol',
  more: 'More',
  shifts: 'Shifts',
  eob: 'Occurrence book',
  alertness: 'Alertness',
  incidents: 'Incidents',
  supervise: 'Guards on post',
  geofence: 'Geofencing',
};

const styles = {
  boot: {
    flex: 1,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
    backgroundColor: colors.navy,
  },
};
