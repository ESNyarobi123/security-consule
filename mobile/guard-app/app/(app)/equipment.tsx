import { useCallback, useState } from 'react';
import { Alert, Text } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useOnline } from '@/hooks/useOnline';
import {
  confirmMyEquipment,
  listMyEquipment,
  requestEquipmentReturn,
  type EssEquipment,
} from '@/services/field';
import { colors } from '@/ui/theme';
import {
  Choice,
  Choices,
  Banner,
  Button,
  Card,
  Empty,
  IconBadge,
  Screen,
} from '@/ui/ui';

export default function EquipmentScreen() {
  const online = useOnline();
  const [rows, setRows] = useState<EssEquipment[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [filter, setFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const stateOf = (r: EssEquipment) =>
    r.status === 'RETURN_REQUESTED' || r.returnRequestedAt
      ? 'Returning'
      : r.confirmedAt
        ? 'Confirmed'
        : 'To confirm';
  const visible = rows.filter((r) => filter === 'All' || stateOf(r) === filter);
  const [missing, setMissing] = useState(false);

  const load = useCallback(async () => {
    if (!online) return;
    setError(null);
    setMissing(false);
    setLoading(true);
    try {
      setRows(await listMyEquipment());
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e);
      if (/ESS_PROFILE_MISSING/i.test(text) || /linked/i.test(text)) {
        setMissing(true);
        setRows([]);
      } else {
        setRows([]);
        setError(text);
      }
    } finally {
      setLoading(false);
    }
  }, [online]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function onConfirm(id: string, returning = false) {
    setBusyId(id);
    setError(null);
    setMessage(null);
    try {
      if (returning) await requestEquipmentReturn(id);
      else await confirmMyEquipment(id);
      setMessage(
        returning
          ? 'Return requested. The storekeeper will confirm receipt.'
          : 'Kit confirmed for this assignment.',
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Confirm failed');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Screen>
      <Banner
        icon="radio-outline"
        text="Confirm equipment when you receive it. The storekeeper signs off on returns."
      />
      {!online ? (
        <Banner
          tone="warn"
          icon="cloud-offline-outline"
          text="Connect to the network to load your kit."
        />
      ) : null}
      {message ? (
        <Banner tone="ok" icon="checkmark-circle" text={message} />
      ) : null}
      {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}
      {missing ? (
        <Banner
          tone="error"
          icon="person-outline"
          text="Ask HR to link your employee profile before you can confirm kit."
        />
      ) : null}
      <Choices>
        {['All', 'To confirm', 'Confirmed', 'Returning'].map((s) => (
          <Choice
            key={s}
            active={filter === s}
            label={s}
            onPress={() => setFilter(s)}
          />
        ))}
      </Choices>
      {loading && online ? <Text>Loading kit…</Text> : null}
      {visible.length === 0 && !missing && !error && !loading && online ? (
        <Empty
          icon="cube-outline"
          title={rows.length ? 'No matching kit' : 'No kit assigned'}
          body={
            rows.length
              ? 'Choose another status to see your kit.'
              : 'Equipment issued by the store appears here.'
          }
        />
      ) : null}
      {visible.map((item) => (
        <Card key={item.assignmentId}>
          <IconBadge name="radio-outline" />
          <Text style={{ color: colors.ink, fontSize: 17, fontWeight: '700' }}>
            {item.name}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 13 }}>
            {item.assetTag}
            {item.category ? ` · ${item.category}` : ''}
          </Text>
          {stateOf(item) === 'Returning' ? (
            <Banner
              tone="warn"
              icon="time-outline"
              text="Return requested · awaiting storekeeper"
            />
          ) : item.confirmedAt ? (
            <Banner
              tone="ok"
              icon="checkmark-circle"
              text="You confirmed this item."
            />
          ) : (
            <Button
              label="I have this"
              icon="checkmark-outline"
              busy={busyId === item.assignmentId}
              disabled={!online || busyId !== null}
              onPress={() => void onConfirm(item.assignmentId)}
            />
          )}
          {stateOf(item) !== 'Returning' ? (
            <Button
              label="Request return"
              icon="return-up-back-outline"
              tone="ghost"
              disabled={!online || busyId !== null}
              onPress={() =>
                Alert.alert('Request return?', item.name, [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Request return',
                    onPress: () => void onConfirm(item.assignmentId, true),
                  },
                ])
              }
            />
          ) : null}
        </Card>
      ))}
    </Screen>
  );
}
