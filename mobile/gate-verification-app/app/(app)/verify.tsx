import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useDuty } from '@/hooks/useDuty';
import { useOnline } from '@/hooks/useOnline';
import { newClientEventId } from '@/lib/uuid';
import { exitGateVisitor, verifyGateCode } from '@/services/verify';
import { colors } from '@/ui/theme';
import { Banner, Button, Field, Screen, Section } from '@/ui/ui';
import type { IconName } from '@/ui/ui';

function normalizeCode(raw: string): string {
  return raw.trim().replace(/\s+/g, '').toUpperCase();
}

type Mode = 'entry' | 'exit';

export default function VerifyScreen() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const initialMode: Mode = params.mode === 'exit' ? 'exit' : 'entry';
  const online = useOnline();
  const { site, selectedGate } = useDuty();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [code, setCode] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attemptRef = useRef<{
    mode: Mode;
    code: string;
    clientEventId: string;
  } | null>(null);

  const isExit = mode === 'exit';

  async function onSubmit() {
    if (!site?.id || !selectedGate?.id) {
      setError('Choose a gate on Duty first.');
      return;
    }
    if (!online) {
      setError('This check needs a live connection.');
      return;
    }
    const normalized =
      mode === 'exit' && /^VIS-/i.test(code.trim())
        ? code.trim().toUpperCase()
        : normalizeCode(code);
    if (normalized.length < 4) {
      setError(
        mode === 'exit'
          ? 'Enter the verification code or the visit reference.'
          : 'Enter the visitor verification code.',
      );
      return;
    }

    let clientEventId: string;
    if (
      attemptRef.current?.code === normalized &&
      attemptRef.current?.mode === mode
    ) {
      clientEventId = attemptRef.current.clientEventId;
    } else {
      clientEventId = newClientEventId();
      attemptRef.current = { mode, code: normalized, clientEventId };
    }

    setBusy(true);
    setError(null);
    try {
      if (mode === 'exit') {
        const response = await exitGateVisitor({
          code: normalized,
          siteId: site.id,
          gateId: selectedGate.id,
          clientEventId,
        });
        attemptRef.current = null;
        setCode('');
        setPhone('');
        router.replace({
          pathname: '/(app)/result',
          params: {
            allowed: response.allowed ? '1' : '0',
            exited: response.exited ? '1' : '0',
            result: response.result,
            visitorName: response.entry.visitorName,
            direction: response.entry.direction ?? 'OUT',
            denyReason: '',
            alerted: '0',
          },
        });
      } else {
        const response = await verifyGateCode({
          code: normalized,
          siteId: site.id,
          gateId: selectedGate.id,
          clientEventId,
          visitorPhone: phone.trim() || undefined,
        });
        attemptRef.current = null;
        setCode('');
        setPhone('');
        const hostNotified =
          !!response.hostNotified?.sms || !!response.hostNotified?.email;
        router.replace({
          pathname: '/(app)/result',
          params: {
            allowed: response.allowed ? '1' : '0',
            exited: '0',
            result: response.result,
            visitorName: response.entry.visitorName,
            direction: response.entry.direction ?? 'IN',
            denyReason: response.entry.denyReason ?? '',
            alerted: response.fieldAlertId ? '1' : '0',
            hostNotified: hostNotified ? '1' : '0',
            idType: response.idType ?? response.entry.idType ?? '',
            idNumber: response.idNumber ?? response.entry.idNumber ?? '',
          },
        });
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : mode === 'exit'
            ? 'Exit punch failed'
            : 'Verification failed',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Banner
        icon={isExit ? 'log-out-outline' : 'scan-outline'}
        text={
          isExit
            ? 'Use the same code, or the visit reference (VIS-…). Exit completes the visit. The code is not kept on this phone.'
            : 'The host already approved this visit. The code works once for entry and is not kept on this phone.'
        }
      />

      <View style={styles.where}>
        <Ionicons name="location-outline" size={16} color={colors.accentInk} />
        <Text style={styles.whereText}>
          {site?.code ?? 'Site'} · {selectedGate?.code ?? 'Choose a gate'}
          {selectedGate?.name ? ` · ${selectedGate.name}` : ''}
        </Text>
      </View>

      <Section title="How they pass" icon="swap-horizontal-outline" />
      <View style={styles.modes}>
        <ModeCard
          icon="log-in-outline"
          label="Entry"
          hint="Check the code"
          active={!isExit}
          onPress={() => {
            setMode('entry');
            setError(null);
          }}
        />
        <ModeCard
          icon="log-out-outline"
          label="Exit"
          hint="Close the visit"
          active={isExit}
          onPress={() => {
            setMode('exit');
            setError(null);
          }}
        />
      </View>

      <Section
        title={isExit ? 'Code or visit reference' : 'Verification code'}
        icon="key-outline"
      />
      <Field
        icon="key-outline"
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        textContentType="oneTimeCode"
        value={code}
        onChangeText={setCode}
        editable={!busy}
        placeholder={isExit ? 'OTP or VIS-…' : 'OTP'}
        style={styles.code}
      />

      {!isExit ? (
        <>
          <Text style={styles.label}>Visitor phone, if they offer it</Text>
          <Field
            icon="call-outline"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={setPhone}
            editable={!busy}
            placeholder="+255…"
          />
        </>
      ) : null}

      {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}
      {!online ? (
        <Banner
          tone="warn"
          icon="cloud-offline-outline"
          text="You are offline. Wait until the connection returns."
        />
      ) : null}

      <Button
        label={isExit ? 'Record exit' : 'Verify code'}
        icon={isExit ? 'log-out-outline' : 'checkmark-circle-outline'}
        tone={isExit ? 'navy' : 'primary'}
        busy={busy}
        disabled={!online || !selectedGate}
        onPress={() => void onSubmit()}
      />
    </Screen>
  );
}

function ModeCard({
  icon,
  label,
  hint,
  active,
  onPress,
}: {
  icon: IconName;
  label: string;
  hint: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.mode, active && styles.modeOn]}
    >
      <Ionicons
        name={icon}
        size={20}
        color={active ? colors.accent : colors.accentInk}
      />
      <Text style={[styles.modeLabel, active && styles.modeLabelOn]}>
        {label}
      </Text>
      <Text style={[styles.modeHint, active && styles.modeHintOn]}>{hint}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  where: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  whereText: { color: colors.muted, fontSize: 13, fontWeight: '600', flex: 1 },
  modes: { flexDirection: 'row', gap: 10 },
  mode: {
    flex: 1,
    backgroundColor: colors.paper,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.line,
    padding: 14,
    gap: 4,
  },
  modeOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  modeLabel: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  modeLabelOn: { color: colors.cream },
  modeHint: { color: colors.muted, fontSize: 12 },
  modeHintOn: { color: '#D0DFDE' },
  label: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  code: { fontSize: 22, fontWeight: '700', letterSpacing: 2 },
});
