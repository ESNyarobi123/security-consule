import { Text } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { useDuty } from '@/hooks/useDuty';
import { colors } from '@/ui/theme';
import { MenuRow } from '@/ui/shell';
import { Banner, Screen, Section } from '@/ui/ui';

export default function MoreScreen() {
  const { user, logout } = useAuth();
  const { site, selectedGate } = useDuty();

  return (
    <Screen>
      <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18 }}>
        {user?.fullName ?? 'Gate officer'}
        {site ? ` · ${site.name}` : ''}
        {selectedGate ? ` · ${selectedGate.code}` : ''}
      </Text>
      <Banner
        icon="information-circle-outline"
        text="Codes are checked with the office and are not saved on this phone. A denial alerts the supervisor and can notify the host, the same as the web desk."
      />
      <Section title="At the gate" icon="scan-outline" />
      <MenuRow
        icon="scan-outline"
        title="Check a code"
        hint="Entry or exit for the gate you selected"
        onPress={() => router.push('/(app)/verify')}
      />
      <MenuRow
        icon="reader-outline"
        title="Today's log"
        hint="Expected visits, movement, and staff cards"
        onPress={() => router.push('/(app)/register')}
      />
      <Section title="Account" icon="person-outline" />
      <MenuRow
        icon="key-outline"
        title="Change password"
        hint="Update the password for this login"
        onPress={() => router.push('/change-password')}
      />
      <MenuRow
        icon="exit-outline"
        title="Sign out"
        hint="Leave this phone signed out"
        danger
        onPress={() => void logout()}
      />
    </Screen>
  );
}
