import { useState } from 'react';
import { Text } from 'react-native';
import { useOnline } from '@/hooks/useOnline';
import { raiseGuardEmergency } from '@/services/field';
import { colors } from '@/ui/theme';
import { IconBadge, Banner, Button, Card, Field, Screen } from '@/ui/ui';

export default function EmergencyScreen() {
  const online = useOnline();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onPanic() {
    if (!online) {
      setError(
        'Emergency needs a live connection so your supervisor sees it now.',
      );
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await raiseGuardEmergency(note);
      setMessage(
        'Your supervisor has a high alert. You cannot clear it yourself.',
      );
      setNote('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Emergency failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Card style={{ borderColor: colors.danger, padding: 20 }}>
        <IconBadge name="warning-outline" danger />
        <Text style={{ color: colors.danger, fontSize: 20, fontWeight: '800' }}>
          Use this only in a real emergency
        </Text>
        <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>
          It sends a high alert for your site straight to the supervisor board.
        </Text>
      </Card>
      {!online ? (
        <Banner
          tone="warn"
          icon="cloud-offline-outline"
          text="You are offline. Stay safe and send the alert as soon as you have a signal."
        />
      ) : null}
      {message ? (
        <Banner tone="ok" icon="checkmark-circle" text={message} />
      ) : null}
      {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}
      <Field
        icon="create-outline"
        placeholder="Optional short note"
        value={note}
        onChangeText={setNote}
      />
      <Button
        tone="danger"
        icon="warning"
        label="Send emergency alert"
        busy={busy}
        disabled={!online}
        onPress={() => void onPanic()}
      />
    </Screen>
  );
}
