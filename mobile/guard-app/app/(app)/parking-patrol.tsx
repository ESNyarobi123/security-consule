import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useOnline } from '@/hooks/useOnline';
import {
  listMyParkingPatrolObservations,
  submitParkingPatrolObservation,
  type ParkingPatrolObservation,
  type ParkingPatrolObservationType,
} from '@/services/parking-patrol';
import { colors } from '@/ui/theme';
import {
  Section,
  Banner,
  Button,
  Card,
  Choice,
  Choices,
  Field,
  Screen,
} from '@/ui/ui';

const TYPES: { id: ParkingPatrolObservationType; label: string }[] = [
  { id: 'IRREGULARITY', label: 'Irregularity' },
  { id: 'SECURITY_OBSERVATION', label: 'Security note' },
  { id: 'ACCIDENT', label: 'Accident' },
  { id: 'SUSPICIOUS_ACTIVITY', label: 'Suspicious' },
  { id: 'DAMAGE', label: 'Damage' },
  { id: 'ILLEGAL_PARKING', label: 'Illegal parking' },
  { id: 'ABANDONED_VEHICLE', label: 'Abandoned vehicle' },
  { id: 'OTHER', label: 'Other' },
];

export default function ParkingPatrolScreen() {
  const online = useOnline();
  const [parkingArea, setParkingArea] = useState('Lot A');
  const [observationType, setObservationType] =
    useState<ParkingPatrolObservationType>('ILLEGAL_PARKING');
  const [plateNumber, setPlateNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recent, setRecent] = useState<ParkingPatrolObservation[]>([]);

  const loadRecent = useCallback(async () => {
    if (!online) return;
    try {
      const list = await listMyParkingPatrolObservations();
      setRecent(list.slice(0, 8));
    } catch {
      /* list is optional on this screen */
    }
  }, [online]);

  useFocusEffect(
    useCallback(() => {
      void loadRecent();
    }, [loadRecent]),
  );

  async function onSubmit() {
    if (!online) {
      setError('Parking notes are sent live. Connect, then submit.');
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const row = await submitParkingPatrolObservation({
        parkingArea,
        observationType,
        plateNumber: plateNumber || undefined,
        notes: notes || undefined,
      });
      setMessage(
        row.fieldAlertId
          ? 'Saved, and the control room was alerted.'
          : 'Parking note saved.',
      );
      setNotes('');
      setPlateNumber('');
      await loadRecent();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Submit failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Banner
        icon="car-outline"
        text="Record what you see in the lot. Accidents, suspicious activity, and abandoned vehicles alert operations."
      />
      {!online ? (
        <Banner
          tone="warn"
          icon="cloud-offline-outline"
          text="You are offline. This note is sent only while you are online."
        />
      ) : null}
      {message ? (
        <Banner tone="ok" icon="checkmark-circle" text={message} />
      ) : null}
      {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}

      <Card>
        <Section title="Observation" icon="car-outline" />
        <Text style={label}>Parking area</Text>
        <Field
          icon="map-outline"
          value={parkingArea}
          onChangeText={setParkingArea}
          placeholder="Lot, zone, or bay row"
        />

        <Text style={label}>What did you see?</Text>
        <Choices>
          {TYPES.map((type) => (
            <Choice
              key={type.id}
              label={type.label}
              active={observationType === type.id}
              onPress={() => setObservationType(type.id)}
            />
          ))}
        </Choices>
      </Card>

      <Card>
        <Section title="Vehicle details" icon="reader-outline" />
        <Text style={label}>Plate, if you have it</Text>
        <Field
          icon="pricetag-outline"
          value={plateNumber}
          onChangeText={setPlateNumber}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="T123 ABC"
        />

        <Text style={label}>Notes</Text>
        <Field
          icon="create-outline"
          value={notes}
          onChangeText={setNotes}
          multiline
          placeholder="What should the next officer know?"
          style={{ minHeight: 88, textAlignVertical: 'top' }}
        />
      </Card>

      <Button
        label="Save parking note"
        icon="checkmark-outline"
        busy={busy}
        disabled={!online || !parkingArea.trim()}
        onPress={() => void onSubmit()}
      />

      {recent.length > 0 ? (
        <Card>
          <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>
            Your recent notes
          </Text>
          {recent.map((row) => (
            <Text key={row.id} style={{ color: colors.muted, fontSize: 13 }}>
              {row.observationType.replace(/_/g, ' ')}
              {row.plateNumber ? ` · ${row.plateNumber}` : ''} ·{' '}
              {row.parkingArea}
            </Text>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const label = {
  color: colors.ink,
  fontSize: 13,
  fontWeight: '700' as const,
};
