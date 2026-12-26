import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { redeemPasswordResetOtp } from '@/services/auth';
import { Banner, Field, Screen } from '@/ui/ui';
import { colors } from '@/ui/theme';

export default function ResetPasswordScreen() {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function onSubmit() {
    setError(null);
    if (newPassword !== confirm) {
      setError('New password and confirmation do not match');
      return;
    }
    setBusy(true);
    try {
      await redeemPasswordResetOtp({
        email: email.trim(),
        otp: otp.trim(),
        newPassword,
      });
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Password reset failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text style={{ color: colors.ink, fontSize: 22, fontWeight: '700' }}>
        Reset password with OTP
      </Text>
      <Text style={{ color: colors.muted, marginTop: 8, marginBottom: 16 }}>
        Ask super admin or admin to email a one-time code, then choose a new password.
      </Text>
      {done ? (
        <Banner
          tone="ok"
          icon="checkmark-circle-outline"
          text="Password updated. Sign in with the new password."
        />
      ) : (
        <>
          <Field
            icon="mail-outline"
            placeholder="Email"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <View style={{ height: 10 }} />
          <Field
            icon="keypad-outline"
            placeholder="OTP from email"
            keyboardType="number-pad"
            value={otp}
            onChangeText={setOtp}
          />
          <View style={{ height: 10 }} />
          <Field
            icon="lock-closed-outline"
            placeholder="New password"
            secureTextEntry
            value={newPassword}
            onChangeText={setNewPassword}
          />
          <View style={{ height: 10 }} />
          <Field
            icon="checkmark-circle-outline"
            placeholder="Confirm new password"
            secureTextEntry
            value={confirm}
            onChangeText={setConfirm}
          />
          {error ? (
            <Banner tone="error" icon="alert-circle-outline" text={error} />
          ) : null}
          <Pressable
            onPress={() => void onSubmit()}
            disabled={busy}
            style={{
              marginTop: 16,
              backgroundColor: colors.accent,
              borderRadius: 12,
              paddingVertical: 14,
              alignItems: 'center',
              opacity: busy ? 0.6 : 1,
            }}
          >
            <Text style={{ color: colors.navy, fontWeight: '700' }}>
              {busy ? 'Saving…' : 'Save new password'}
            </Text>
          </Pressable>
        </>
      )}
      <Pressable onPress={() => router.replace('/login')} style={{ marginTop: 14 }}>
        <Text style={{ color: colors.accentInk, textAlign: 'center' }}>
          Back to sign in
        </Text>
      </Pressable>
    </Screen>
  );
}
