import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Choice, Field } from '@/ui/ui';
import { DEFAULT_LOGIN } from '@/constants/config';
import { useAuth } from '@/hooks/useAuth';

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { ready, token, user, login } = useAuth();
  const [email, setEmail] = useState<string>(DEFAULT_LOGIN.email);
  const [password, setPassword] = useState<string>(DEFAULT_LOGIN.password);
  const [mfa, setMfa] = useState(false);
  const [code, setCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focus, setFocus] = useState<'email' | 'password' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (ready && token) {
    return (
      <Redirect href={user?.mustChangePassword ? '/change-password' : '/(app)'} />
    );
  }

  async function onSubmit() {
    setBusy(true);
    setError(null);
    try {
      await login(email.trim(), password, mfa ? code : undefined);
      router.replace('/(app)');
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Login failed';
      if (/multi-factor|authentication code|MFA_REQUIRED/i.test(message))
        setMfa(true);
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.root}>
      <View style={styles.glow} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scroll,
            { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 24 },
          ]}
        >
          <View style={styles.hero}>
            <View style={styles.badgeRing}>
              <View style={styles.badge}>
                <Ionicons name="shield-checkmark" size={42} color="#9CE5CD" />
              </View>
            </View>
            <Text style={styles.brand}>HIGHLINK</Text>
            <Text style={styles.title}>Guard workspace</Text>
            <Text style={styles.sub}>
              Your shifts, patrol records and employee services.
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Sign in</Text>
            <Text style={styles.cardHint}>Use your HIGHLINK work account.</Text>

            <Text style={styles.label}>Email</Text>
            <View
              style={[styles.field, focus === 'email' && styles.fieldFocused]}
            >
              <Ionicons
                name="mail-outline"
                size={20}
                color={focus === 'email' ? '#17685C' : '#517871'}
              />
              <TextInput
                style={styles.input}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="username"
                autoComplete="email"
                placeholder="name@highlink.co.tz"
                placeholderTextColor="#617A7C"
                value={email}
                onChangeText={setEmail}
                onFocus={() => setFocus('email')}
                onBlur={() => setFocus(null)}
                editable={!busy}
                accessibilityLabel="Email"
              />
            </View>

            <Text style={styles.label}>Password</Text>
            <View
              style={[
                styles.field,
                focus === 'password' && styles.fieldFocused,
              ]}
            >
              <Ionicons
                name="lock-closed-outline"
                size={20}
                color={focus === 'password' ? '#17685C' : '#517871'}
              />
              <TextInput
                style={styles.input}
                secureTextEntry={!showPassword}
                textContentType="password"
                autoComplete="password"
                placeholder="Your password"
                placeholderTextColor="#617A7C"
                value={password}
                onChangeText={setPassword}
                onFocus={() => setFocus('password')}
                onBlur={() => setFocus(null)}
                editable={!busy}
                accessibilityLabel="Password"
              />
              <Pressable
                hitSlop={10}
                onPress={() => setShowPassword((open) => !open)}
                accessibilityLabel={
                  showPassword ? 'Hide password' : 'Show password'
                }
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color="#517871"
                />
              </Pressable>
            </View>

            <View style={{ marginTop: 12, gap: 8 }}>
              <Choice
                label="Use authenticator code"
                active={mfa}
                onPress={() => setMfa(!mfa)}
              />
              {mfa ? (
                <Field
                  icon="key-outline"
                  placeholder="6-digit code"
                  maxLength={6}
                  keyboardType="number-pad"
                  value={code}
                  onChangeText={setCode}
                />
              ) : null}
            </View>
            {error ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={18} color="#9B2C2C" />
                <Text style={styles.error}>{error}</Text>
              </View>
            ) : null}

            <Pressable
              style={({ pressed }) => [
                styles.button,
                pressed && styles.buttonPressed,
                busy && styles.buttonDisabled,
              ]}
              onPress={() => void onSubmit()}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Sign in"
            >
              {busy ? (
                <ActivityIndicator color="#103A36" />
              ) : (
                <>
                  <Ionicons name="log-in-outline" size={20} color="#103A36" />
                  <Text style={styles.buttonText}>Sign in</Text>
                </>
              )}
            </Pressable>

            <Pressable
              onPress={() => router.push('/reset-password')}
              accessibilityRole="link"
            >
              <Text style={{ color: '#9CE5CD', textAlign: 'center', marginTop: 14 }}>
                Forgot password? Use the code sent to your email
              </Text>
            </Pressable>
            <View style={styles.secureRow}>
              <Ionicons name="shield-outline" size={14} color="#517871" />
              <Text style={styles.secure}>
                Session stays on this phone until you sign out.
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#102F33',
  },
  flex: { flex: 1 },
  glow: {
    position: 'absolute',
    top: 18,
    alignSelf: 'center',
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: '#17444B',
    opacity: 0.9,
  },
  scroll: {
    paddingHorizontal: 22,
  },
  hero: {
    alignItems: 'flex-start',
    paddingVertical: 24,
  },
  badgeRing: {
    width: 68,
    height: 68,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(156, 229, 205, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(156, 229, 205, 0.08)',
  },
  badge: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: '#194147',
    borderWidth: 1.5,
    borderColor: '#9CE5CD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: {
    marginTop: 12,
    color: '#9CE5CD',
    fontSize: 12,
    letterSpacing: 4,
    fontWeight: '700',
  },
  title: {
    marginTop: 6,
    color: '#F7FAF9',
    fontSize: 40,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  sub: {
    marginTop: 8,
    color: '#C5D0DC',
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'left',
    maxWidth: 300,
  },
  card: {
    backgroundColor: '#F7FAF9',
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 18,
  },
  cardTitle: {
    color: '#102C31',
    fontSize: 20,
    fontWeight: '700',
  },
  cardHint: {
    marginTop: 4,
    marginBottom: 6,
    color: '#526B70',
    fontSize: 13,
  },
  label: {
    marginTop: 14,
    marginBottom: 6,
    color: '#3E4C5C',
    fontSize: 13,
    fontWeight: '600',
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#D7E2DF',
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 52,
  },
  fieldFocused: {
    borderColor: '#25766B',
    backgroundColor: '#F0FBF6',
  },
  input: {
    flex: 1,
    color: '#102C31',
    fontSize: 16,
    paddingVertical: 12,
  },
  errorBox: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FDECEC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  error: {
    flex: 1,
    color: '#9B2C2C',
    fontSize: 13,
    lineHeight: 18,
  },
  button: {
    marginTop: 18,
    backgroundColor: '#9CE5CD',
    borderRadius: 14,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  buttonPressed: { opacity: 0.88 },
  buttonDisabled: { opacity: 0.7 },
  buttonText: {
    color: '#103A36',
    fontWeight: '700',
    fontSize: 16,
  },
  secureRow: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secure: {
    color: '#6B5A42',
    fontSize: 12,
  },
});
