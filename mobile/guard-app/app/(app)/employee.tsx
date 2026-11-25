import { useCallback, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useOnline } from '@/hooks/useOnline';
import {
  friendly,
  loadRecords,
  services,
  type Records,
  type Service,
} from '@/services/employee';
import {
  Banner,
  Button,
  Card,
  Choice,
  Choices,
  Empty,
  Field,
  Screen,
  Section,
  StatusPill,
} from '@/ui/ui';
import { colors } from '@/ui/theme';
import {
  EmployeeActions,
  LoanActions,
  AccountSecurity,
} from '@/ui/employee-actions';

export default function EmployeeScreen() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  const service = Object.prototype.hasOwnProperty.call(services, section ?? '')
    ? (section as Service)
    : 'profile';
  return <RecordList key={service} service={service} />;
}

function RecordList({ service }: { service: Service }) {
  const online = useOnline();
  const [data, setData] = useState<Records | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((n) => n + 1);
  useFocusEffect(
    useCallback(() => {
      let current = true;
      setError('');
      setData(null);
      if (online)
        void loadRecords(service)
          .then((value) => {
            if (current) setData(value);
          })
          .catch((e) => {
            if (current)
              setError(
                /ESS_PROFILE_MISSING|not linked/i.test(e.message)
                  ? 'Ask HR to link your employee profile to this account.'
                  : e.message,
              );
          });
      return () => {
        current = false;
      };
    }, [service, online, revision]),
  );
  const meta = services[service];
  const entries = data?.entries ?? [];
  const statuses = [
    ...new Set(entries.map((r) => r.status).filter((s): s is string => !!s)),
  ];
  const active =
    statuses.length > 1 && statuses.includes(filter) ? filter : 'All';
  const rows = entries.filter(
    (r) =>
      (active === 'All' || active === r.status) &&
      (entries.length < 2 ||
        (r.title + ' ' + r.detail)
          .toLowerCase()
          .includes(query.trim().toLowerCase())),
  );
  return (
    <Screen>
      <Section icon={meta.icon} title={meta.name} />
      {!online ? (
        <Banner
          tone="warn"
          icon="cloud-offline-outline"
          text="Connect to view your employee records."
        />
      ) : service === 'security' ? (
        <AccountSecurity />
      ) : error ? (
        <>
          <Banner tone="error" icon="alert-circle" text={error} />
          <Button label="Try again" icon="refresh" onPress={refresh} />
        </>
      ) : !data ? (
        <ActivityIndicator color={colors.accentInk} />
      ) : (
        <>
          {data.note ? <Banner icon={meta.icon} text={data.note} /> : null}
          {service === 'leave' || service === 'cash' || service === 'loans' ? (
            <EmployeeActions service={service} refresh={refresh} />
          ) : null}
          {entries.length > 1 ? (
            <Card>
              <Field
                icon="search-outline"
                placeholder={'Search ' + meta.name.toLowerCase()}
                value={query}
                onChangeText={setQuery}
              />
              {statuses.length > 1 ? (
                <Choices>
                  {['All', ...statuses].map((s) => (
                    <Choice
                      key={s}
                      label={friendly(s)}
                      active={s === active}
                      onPress={() => setFilter(s)}
                    />
                  ))}
                </Choices>
              ) : null}
            </Card>
          ) : null}
          {rows.length === 0 ? (
            <Empty
              icon={meta.icon}
              title={entries.length ? 'No matching records' : 'No records yet'}
            />
          ) : null}
          {rows.map((r) => (
            <Card key={r.id}>
              {r.status ? <StatusPill value={friendly(r.status)} /> : null}
              <Text
                style={{ fontSize: 18, color: colors.ink, fontWeight: '700' }}
              >
                {r.title}
              </Text>
              <Text style={{ color: colors.muted, lineHeight: 22 }}>
                {r.detail}
              </Text>
              {service === 'loans' ? (
                <LoanActions entry={r} refresh={refresh} />
              ) : null}
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}
