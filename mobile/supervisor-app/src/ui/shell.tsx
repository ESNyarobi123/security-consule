import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/ui/theme';
import type { IconName } from '@/ui/ui';

const MAIN_TABS = ['index', 'attendance', 'alerts', 'patrols', 'more'] as const;
const HIDDEN = new Set(['shifts', 'eob', 'alertness', 'incidents', 'supervise', 'geofence']);

export function SupervisorHeader({
  title,
  showBack,
  detail,
}: {
  title: string;
  showBack: boolean;
  detail?: string | null;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
      {showBack ? (
        <Pressable
          accessibilityLabel="Back"
          hitSlop={12}
          style={styles.mark}
          onPress={() =>
            router.canGoBack() ? router.back() : router.navigate('/(app)/more')
          }
        >
          <Ionicons name="chevron-back" size={22} color={colors.accent} />
        </Pressable>
      ) : (
        <View style={styles.mark}>
          <Ionicons name="people" size={18} color={colors.accent} />
        </View>
      )}
      <View style={styles.headerText}>
        <Text style={styles.brand}>HIGHLINK</Text>
        <Text style={styles.title}>{title}</Text>
      </View>
      {detail ? (
        <Text style={styles.detail} numberOfLines={2}>
          {detail}
        </Text>
      ) : null}
    </View>
  );
}

type TabRoute = { key: string; name: string };

export function SupervisorTabBar({
  state,
  navigation,
}: {
  state: { index: number; routes: TabRoute[] };
  navigation: { navigate: (name: string) => void };
}) {
  const insets = useSafeAreaInsets();
  const routes = state?.routes ?? [];
  const visible = routes.filter((route) =>
    (MAIN_TABS as readonly string[]).includes(route.name),
  );
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {visible.map((route) => {
        const index = routes.findIndex((item) => item.key === route.key);
        const active = state?.index === index;
        const meta = TAB_META[route.name];
        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={styles.tab}
            onPress={() => {
              if (!active) navigation.navigate(route.name);
            }}
          >
            <View style={[styles.iconWrap, active && styles.iconWrapOn]}>
              <Ionicons
                name={meta.icon}
                size={20}
                color={active ? '#103A36' : colors.muted}
              />
            </View>
            <Text style={[styles.label, active && styles.labelOn]}>
              {meta.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const TAB_META: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Board', icon: 'shield-checkmark' },
  attendance: { label: 'Duty', icon: 'checkmark-circle' },
  alerts: { label: 'Alerts', icon: 'pulse' },
  patrols: { label: 'Patrol', icon: 'walk' },
  more: { label: 'More', icon: 'grid' },
};

export function isHiddenScreen(name: string): boolean {
  return HIDDEN.has(name);
}

export function MenuRow({
  icon,
  title,
  hint,
  onPress,
  danger,
}: {
  icon: IconName;
  title: string;
  hint?: string;
  onPress: () => void;
  danger?: boolean;
  children?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={[styles.rowIcon, danger && styles.rowIconDanger]}>
        <Ionicons
          name={icon}
          size={20}
          color={danger ? '#9B1C1C' : colors.accentInk}
        />
      </View>
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, danger && styles.rowTitleDanger]}>
          {title}
        </Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color="#638781" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.navy,
    paddingHorizontal: 16,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  mark: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.navySoft,
  },
  headerText: { flex: 1 },
  brand: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2.4,
  },
  title: { color: colors.cream, fontSize: 22, fontWeight: '700', marginTop: 1 },
  detail: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '700',
    maxWidth: 110,
    textAlign: 'right',
  },
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.paper,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  tab: { flex: 1, alignItems: 'center', gap: 4 },
  iconWrap: {
    width: 48,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapOn: { backgroundColor: colors.accent },
  label: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  labelOn: { color: colors.accentInk, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.paper,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
  },
  rowPressed: { opacity: 0.9 },
  rowIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#DCF2E9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowIconDanger: { backgroundColor: colors.dangerBg },
  rowText: { flex: 1 },
  rowTitle: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  rowTitleDanger: { color: '#9B1C1C' },
  rowHint: { color: colors.muted, fontSize: 12, marginTop: 2 },
});
