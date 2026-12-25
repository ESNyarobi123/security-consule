import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { changePassword } from '@/services/auth';
import { Banner, Field, Screen } from '@/ui/ui';
import { colors } from '@/ui/theme';

export default function ChangePasswordScreen() {
  const { ready, token, user, refreshSession, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const forced = user?.mustChangePassword === true;

  if (ready && !token) return <Redirect href="/login" />;

  async function onSubmit() {
    setError(null);
    if (newPassword !== confirm) {
      setError('New password and confirmation do not match');
      return;
    }
    setBusy(true);
    try {
      await changePassword(currentPassword, newPassword);
      await refreshSession();
      router.replace('/(app)');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Password change failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text style={{ color: colors.ink, fontSize: 22, fontWeight: '700' }}>
        {forced ? 'Set a new password' : 'Change password'}
      </Text>
      <Text style={{ color: colors.muted, marginTop: 8, marginBottom: 16 }}>
        {forced
          ? 'Replace the temporary password before using this app.'
          : 'Other signed-in sessions will be closed after the change.'}
      </Text>
      <Field
        icon="lock-closed-outline"
        placeholder="Current password"
        secureTextEntry
        value={currentPassword}
        onChangeText={setCurrentPassword}
      />
      <View style={{ height: 10 }} />
      <Field
        icon="key-outline"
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
      {error ? <Banner tone="error" icon="alert-circle-outline" text={error} /> : null}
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
          {busy ? 'Saving…' : 'Save password'}
        </Text>
      </Pressable>
      {!forced ? (
        <Pressable onPress={() => router.back()} style={{ marginTop: 14 }}>
          <Text style={{ color: colors.accentInk, textAlign: 'center' }}>Cancel</Text>
        </Pressable>
      ) : null}
      <Pressable
        onPress={() => {
          void logout().then(() => router.replace('/login'));
        }}
        style={{ marginTop: 14 }}
      >
        <Text style={{ color: colors.muted, textAlign: 'center' }}>Sign out</Text>
      </Pressable>
    </Screen>
  );
}
