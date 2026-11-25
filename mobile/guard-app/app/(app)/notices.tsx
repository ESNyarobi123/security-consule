import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useOnline } from '@/hooks/useOnline';
import { listMyNotices, type EssNotice } from '@/services/field';
import { colors } from '@/ui/theme';
import { Field, Choice, Choices, Banner, Card, Empty, Screen } from '@/ui/ui';

export default function NoticesScreen() {
  const online = useOnline();
  const [rows, setRows] = useState<EssNotice[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [channel, setChannel] = useState('All');
  const [loading, setLoading] = useState(true);
  const channels = ['All', ...new Set(rows.map((n) => n.channel))];
  const selected = channels.includes(channel) ? channel : 'All';
  const visible = rows.filter(
    (n) =>
      (selected === 'All' || n.channel === selected) &&
      [n.subject, n.body]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const [missing, setMissing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!online) return;
      let current = true;
      setLoading(true);
      setError(null);
      setMissing(false);
      void listMyNotices()
        .then((data) => {
          if (current) setRows(data);
        })
        .catch((e: unknown) => {
          if (!current) return;
          setRows([]);
          const text = e instanceof Error ? e.message : String(e);
          if (/ESS_PROFILE_MISSING/i.test(text) || /linked/i.test(text)) {
            setMissing(true);
          } else {
            setError(text);
          }
        })
        .finally(() => {
          if (current) setLoading(false);
        });
      return () => {
        current = false;
      };
    }, [online]),
  );

  return (
    <Screen>
      <Card>
        <Field
          icon="search-outline"
          placeholder="Search messages"
          value={query}
          onChangeText={setQuery}
        />
        {channels.length > 1 ? (
          <Choices>
            {channels.map((c) => (
              <Choice
                key={c}
                label={c}
                active={selected === c}
                onPress={() => setChannel(c)}
              />
            ))}
          </Choices>
        ) : null}
      </Card>
      {loading && online ? (
        <Text style={{ color: colors.muted }}>Loading messages…</Text>
      ) : null}
      {!online ? (
        <Banner
          tone="warn"
          icon="cloud-offline-outline"
          text="Connect to the network to load messages."
        />
      ) : null}
      {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}
      {missing ? (
        <Banner
          tone="error"
          icon="person-outline"
          text="Ask HR to link your employee profile to see messages."
        />
      ) : null}
      {visible.length === 0 && online && !loading && !missing && !error ? (
        <Empty
          icon="chatbubble-ellipses-outline"
          title={rows.length ? 'No matching messages' : 'No messages'}
          body={
            rows.length
              ? 'Try another search or channel.'
              : 'Messages from the office appear here.'
          }
        />
      ) : null}
      {visible.map((notice) => (
        <Card key={notice.id}>
          <Text
            style={{ color: colors.accentInk, fontSize: 11, fontWeight: '700' }}
          >
            {notice.channel} · {new Date(notice.createdAt).toLocaleDateString()}{' '}
            · {notice.status}
          </Text>
          <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>
            {notice.subject || 'Notice'}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>
            {notice.body}
          </Text>
        </Card>
      ))}
    </Screen>
  );
}
