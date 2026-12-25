import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { DutyProvider } from '@/hooks/useDuty';
import { useAuth } from '@/hooks/useAuth';
import { colors } from '@/ui/theme';
import { GateHeader, GateTabBar } from '@/ui/shell';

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
    <DutyProvider>
      <Tabs
        screenOptions={({ route }) => ({
          title: TITLES[route.name] ?? route.name,
          header: ({ options }) => (
            <GateHeader
              title={String(options.title ?? route.name)}
              showBack={route.name === 'result'}
              detail={route.name === 'result' ? null : user?.fullName}
            />
          ),
          sceneStyle: { backgroundColor: colors.canvas },
        })}
        tabBar={(props) => <GateTabBar {...props} />}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="verify" />
        <Tabs.Screen name="register" />
        <Tabs.Screen name="more" />
        <Tabs.Screen name="result" options={{ href: null }} />
      </Tabs>
    </DutyProvider>
  );
}

const TITLES: Record<string, string> = {
  index: 'Duty',
  verify: 'Check',
  register: 'Log',
  more: 'More',
  result: 'Result',
};
