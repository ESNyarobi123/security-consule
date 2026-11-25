import { useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/ui/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Screen({
  children,
  scroll = true,
}: {
  children: ReactNode;
  scroll?: boolean;
}) {
  if (!scroll) {
    return <View style={styles.screen}>{children}</View>;
  }
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.scroll, { paddingBottom: 28 }]}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

export function Section({ title, icon }: { title: string; icon: IconName }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 9,
        alignItems: 'center',
        marginTop: 4,
      }}
    >
      <Ionicons name={icon} size={19} color={colors.accentInk} />
      <Text
        accessibilityRole="header"
        style={{ flex: 1, color: colors.ink, fontSize: 18, fontWeight: '700' }}
      >
        {title}
      </Text>
    </View>
  );
}

export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function StatusPill({ value }: { value: string }) {
  const palette = /reject|denied|cancel|missed|failed/i.test(value)
    ? [colors.dangerBg, colors.danger]
    : /pending|waiting|review/i.test(value)
      ? [colors.warnBg, colors.warn]
      : /approved|complete|confirmed|active|paid/i.test(value)
        ? [colors.okBg, colors.ok]
    : /allowed|check in/i.test(value)
      ? [colors.okBg, colors.ok]
        : [colors.canvas, colors.ink];
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        borderRadius: 16,
        backgroundColor: palette[0],
        paddingVertical: 4,
        paddingHorizontal: 9,
      }}
    >
      <Text style={{ color: palette[1], fontWeight: '700', fontSize: 12 }}>
        {value}
      </Text>
    </View>
  );
}

export function Banner({
  tone = 'info',
  icon,
  text,
}: {
  tone?: 'info' | 'ok' | 'warn' | 'error';
  icon: IconName;
  text: string;
}) {
  const map = {
    info: { bg: '#E8EEF5', fg: '#24384C' },
    ok: { bg: colors.okBg, fg: colors.ok },
    warn: { bg: colors.warnBg, fg: '#7A4E00' },
    error: { bg: colors.dangerBg, fg: colors.danger },
  }[tone];
  return (
    <View style={[styles.banner, { backgroundColor: map.bg }]}>
      <Ionicons name={icon} size={18} color={map.fg} />
      <Text style={[styles.bannerText, { color: map.fg }]}>{text}</Text>
    </View>
  );
}

export function Field({
  icon,
  endIcon,
  onEndPress,
  style,
  onFocus,
  onBlur,
  ...props
}: TextInputProps & {
  icon?: IconName;
  endIcon?: IconName;
  onEndPress?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={[
        styles.field,
        focused && { borderColor: '#25766B', backgroundColor: '#F0FBF6' },
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={18}
          color={focused ? colors.accentInk : '#517871'}
        />
      ) : null}
      <TextInput
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        accessibilityLabel={props.placeholder}
        placeholderTextColor="#617A7C"
        style={[styles.input, style]}
        {...props}
      />
      {endIcon ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={onEndPress}
          disabled={!onEndPress}
        >
          <Ionicons name={endIcon} size={18} color={colors.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function Button({
  label,
  icon,
  onPress,
  disabled,
  busy,
  tone = 'primary',
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  tone?: 'primary' | 'navy' | 'danger' | 'ghost';
}) {
  const palette = {
    primary: { bg: colors.accent, fg: '#103A36' },
    navy: { bg: colors.navy, fg: colors.cream },
    danger: { bg: '#9B1C1C', fg: '#FFFFFF' },
    ghost: { bg: colors.paper, fg: colors.navy },
  }[tone];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled || busy), busy: !!busy }}
      disabled={disabled || busy}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: palette.bg },
        tone === 'ghost' && styles.ghost,
        (disabled || busy) && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={palette.fg} /> : null}
          <Text style={[styles.buttonText, { color: palette.fg }]}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function Choice({
  label,
  icon,
  active,
  onPress,
}: {
  label: string;
  icon?: IconName;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={[styles.choice, active && styles.choiceOn]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={15}
          color={active ? colors.cream : colors.accentInk}
        />
      ) : null}
      <Text style={[styles.choiceText, active && styles.choiceTextOn]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Choices({ children }: { children: ReactNode }) {
  return <View style={styles.choices}>{children}</View>;
}

export function Empty({
  icon,
  title,
  body,
}: {
  icon: IconName;
  title: string;
  body?: string;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={26} color={colors.accentInk} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {body ? <Text style={styles.emptyBody}>{body}</Text> : null}
    </View>
  );
}

export function IconBadge({
  name,
  danger,
}: {
  name: IconName;
  danger?: boolean;
}) {
  return (
    <View style={[styles.iconBadge, danger && styles.iconBadgeDanger]}>
      <Ionicons
        name={name}
        size={20}
        color={danger ? '#9B1C1C' : colors.accentInk}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  scroll: { padding: 16, gap: 12 },
  card: {
    backgroundColor: colors.paper,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    gap: 8,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  bannerText: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.paper,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 52,
  },
  input: {
    flex: 1,
    color: colors.ink,
    fontSize: 16,
    paddingVertical: 12,
  },
  button: {
    minHeight: 52,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ghost: { borderWidth: 1.5, borderColor: colors.line },
  buttonText: { fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.88 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.paper,
    paddingHorizontal: 12,
    minHeight: 40,
    justifyContent: 'center',
    paddingVertical: 8,
  },
  choiceOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  choiceText: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  choiceTextOn: { color: colors.cream },
  empty: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 12,
    gap: 6,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#DCF2E9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  emptyBody: {
    color: colors.muted,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#DCF2E9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBadgeDanger: { backgroundColor: colors.dangerBg },
});
