import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { countPending } from '@/offline/outbox';
import { MenuRow } from '@/ui/shell';
import { services, type Service } from '@/services/employee';
import { openService } from '@/ui/employee-overview';
import { Empty, Field, Section, Screen } from '@/ui/ui';

export default function MoreScreen() {
  const { logout } = useAuth();
  const [pending, setPending] = useState(0);

  useFocusEffect(
    useCallback(() => {
      void countPending()
        .then(setPending)
        .catch(() => setPending(0));
    }, []),
  );

  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const fieldTools = [
    {
      name: 'Parking patrol',
      icon: 'car-outline',
      hint: 'Log a vehicle or parking observation',
      path: '/(app)/parking-patrol',
    },
    {
      name: 'Equipment kit',
      icon: 'radio-outline',
      hint: 'Confirm or return issued equipment',
      path: '/(app)/equipment',
    },
    {
      name: 'Messages',
      icon: 'mail-outline',
      hint: 'Read messages from the office',
      path: '/(app)/notices',
    },
    {
      name: 'Sync',
      icon: 'cloud-upload-outline',
      hint: pending
        ? pending + ' saved on this phone'
        : 'Nothing is waiting to send',
      path: '/(app)/outbox',
    },
    {
      name: 'Emergency',
      icon: 'warning-outline',
      hint: 'Alert your supervisor',
      path: '/(app)/emergency',
    },
  ] as const;
  const tools = fieldTools.filter((t) =>
    (t.name + ' ' + t.hint).toLowerCase().includes(term),
  );
  const matches = (Object.keys(services) as Service[]).filter((k) =>
    services[k].name.toLowerCase().includes(term),
  );
  return (
    <Screen>
      <Field
        icon="search-outline"
        placeholder="Find a tool or employee service"
        value={query}
        onChangeText={setQuery}
      />
      {tools.length ? (
        <Section title="Field operations" icon="shield-outline" />
      ) : null}
      {tools.map((t) => (
        <MenuRow
          key={t.path}
          title={t.name}
          hint={t.hint}
          icon={t.icon}
          danger={t.name === 'Emergency'}
          onPress={() => router.push(t.path)}
        />
      ))}
      {matches.length ? (
        <Section title="Employee services" icon="briefcase-outline" />
      ) : null}
      {matches.map((key) => (
        <MenuRow
          key={key}
          icon={services[key].icon}
          title={services[key].name}
          onPress={() => openService(key)}
        />
      ))}
      {!matches.length && !tools.length ? (
        <Empty
          icon="search-outline"
          title="No matching tools"
          body="Try another name or clear your search."
        />
      ) : null}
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
        onPress={() => void logout()}
      />
    </Screen>
  );
}
