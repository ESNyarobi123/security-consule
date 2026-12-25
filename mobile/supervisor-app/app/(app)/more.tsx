import { Text } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { useSiteDuty } from '@/hooks/useSiteDuty';
import { colors } from '@/ui/theme';
import { MenuRow } from '@/ui/shell';
import { Banner, Screen, Section } from '@/ui/ui';

export default function MoreScreen() {
  const { user, logout } = useAuth();
  const { site } = useSiteDuty();

  return (
    <Screen>
      <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18 }}>
        {user?.fullName ?? 'Supervisor'}
        {site ? ` · ${site.name}` : ''}
        {user?.roles?.length
          ? ` · ${user.roles[0]?.split('_').join(' ')}`
          : ''}
      </Text>
      <Banner
        icon="information-circle-outline"
        text="The same desk as Branch Operations on the web: attendance, shifts, the occurrence book, alertness, incidents, and guards on post."
      />
      <Section title="Site desk" icon="business-outline" />
      <MenuRow
        icon="swap-horizontal-outline"
        title="Shifts and replacements"
        hint="Confirm who is on post, or send a replacement"
        onPress={() => router.push('/(app)/shifts')}
      />
      <MenuRow
        icon="book-outline"
        title="Occurrence book"
        hint="Inspection notes and shift reports. A second officer approves."
        onPress={() => router.push('/(app)/eob')}
      />
      <MenuRow
        icon="pulse-outline"
        title="Alertness"
        hint="Scheduled checks. Mark a past-due check as missed."
        onPress={() => router.push('/(app)/alertness')}
      />
      <MenuRow
        icon="warning-outline"
        title="Incidents"
        hint="Investigate, resolve, and close. You cannot close your own report."
        onPress={() => router.push('/(app)/incidents')}
      />
      <MenuRow
        icon="people-outline"
        title="Guards on post"
        hint="Active deployments at your sites"
        onPress={() => router.push('/(app)/supervise')}
      />
      <MenuRow
        icon="navigate-outline"
        title="Geofencing"
        hint="Set each site's lindo pin and radius"
        onPress={() => router.push('/(app)/geofence')}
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
