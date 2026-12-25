import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '@/hooks/useAuth';
import { colors } from '@/ui/theme';
import { GuardHeader, GuardTabBar } from '@/ui/shell';

const HIDDEN = new Set([
  'employee',
  'emergency',
  'parking-patrol',
  'equipment',
  'notices',
  'outbox',
]);

export default function AppLayout() {
  const { ready, token, user } = useAuth();

  if (!ready) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: colors.navy,
        }}
      >
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (!token) {
    return <Redirect href="/login" />;
  }

  if (user?.mustChangePassword) {
    return <Redirect href="/change-password" />;
  }

  return (
    <Tabs
      backBehavior="history"
      screenOptions={({ route }) => ({
        title: TITLES[route.name] ?? route.name,
        header: ({ options }) => (
          <GuardHeader
            title={String(options.title ?? route.name)}
            showBack={HIDDEN.has(route.name)}
            detail={HIDDEN.has(route.name) ? null : user?.fullName}
          />
        ),
        sceneStyle: { backgroundColor: colors.canvas },
      })}
      tabBar={(props) => <GuardTabBar {...props} />}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="patrol" />
      <Tabs.Screen name="alertness" />
      <Tabs.Screen name="incident" />
      <Tabs.Screen name="more" />
      <Tabs.Screen name="employee" options={{ href: null }} />
      <Tabs.Screen name="emergency" options={{ href: null }} />
      <Tabs.Screen name="parking-patrol" options={{ href: null }} />
      <Tabs.Screen name="equipment" options={{ href: null }} />
      <Tabs.Screen name="notices" options={{ href: null }} />
      <Tabs.Screen name="outbox" options={{ href: null }} />
    </Tabs>
  );
}

const TITLES: Record<string, string> = {
  index: 'Duty dashboard',
  employee: 'Employee services',
  patrol: 'Patrol',
  alertness: 'Alertness',
  incident: 'Incident',
  more: 'Post tools',
  emergency: 'Emergency',
  'parking-patrol': 'Parking',
  equipment: 'Kit',
  notices: 'Messages',
  outbox: 'Sync',
};
