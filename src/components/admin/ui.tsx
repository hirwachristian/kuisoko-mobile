import React, { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  TextInputProps,
  ViewStyle,
  TextStyle,
  Animated,
  Easing,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polyline, Polygon } from 'react-native-svg';
import { Search, X } from 'lucide-react-native';
import { AppColors } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import { useCountUp } from '../../hooks/useCountUp';

// Shared building blocks for every admin screen. Same visual language as the website's admin
// (frontend/components/admin/ui.tsx): white cards on a slate-50 canvas, one brand accent
// (emerald), color reserved for meaning (status, alerts) rather than decoration. Every component
// pulls live colors from useAppTheme() so dark mode applies automatically.
//
// Button, TextField, FieldLabel, StatusBadge and EmptyState are also used by customer screens.
// Those keep their original storefront look unless rendered inside <AdminScope> (set up once in
// AdminNavigator), so the admin redesign never changes the shop side.

type IconType = React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

const AdminScopeContext = createContext(false);
export const AdminScope: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AdminScopeContext.Provider value>{children}</AdminScopeContext.Provider>
);
const useInAdmin = () => useContext(AdminScopeContext);

/* ----------------------------------------------------------------------------------------------
 * Tones (badges, dots, icon chips)
 * -------------------------------------------------------------------------------------------- */

export type Tone = 'neutral' | 'green' | 'amber' | 'red' | 'blue' | 'violet' | 'sky' | 'orange';
interface ToneColors { bg: string; fg: string; border: string; dot: string }

const LIGHT_TONES: Record<Tone, ToneColors> = {
  neutral: { bg: '#f1f5f9', fg: '#334155', border: '#e2e8f0', dot: '#94a3b8' },
  green: { bg: '#ecfdf5', fg: '#047857', border: '#a7f3d0', dot: '#10b981' },
  amber: { bg: '#fffbeb', fg: '#92400e', border: '#fde68a', dot: '#f59e0b' },
  red: { bg: '#fff1f2', fg: '#be123c', border: '#fecdd3', dot: '#f43f5e' },
  blue: { bg: '#eff6ff', fg: '#1d4ed8', border: '#bfdbfe', dot: '#3b82f6' },
  violet: { bg: '#f5f3ff', fg: '#6d28d9', border: '#ddd6fe', dot: '#8b5cf6' },
  sky: { bg: '#f0f9ff', fg: '#0369a1', border: '#bae6fd', dot: '#0ea5e9' },
  orange: { bg: '#fff7ed', fg: '#c2410c', border: '#fed7aa', dot: '#f97316' },
};
const DARK_TONES: Record<Tone, ToneColors> = {
  neutral: { bg: '#1e293b', fg: '#cbd5e1', border: '#334155', dot: '#94a3b8' },
  green: { bg: '#022c22', fg: '#6ee7b7', border: '#064e3b', dot: '#10b981' },
  amber: { bg: '#451a03', fg: '#fcd34d', border: '#78350f', dot: '#f59e0b' },
  red: { bg: '#4c0519', fg: '#fda4af', border: '#881337', dot: '#f43f5e' },
  blue: { bg: '#172554', fg: '#93c5fd', border: '#1e3a8a', dot: '#3b82f6' },
  violet: { bg: '#2e1065', fg: '#c4b5fd', border: '#4c1d95', dot: '#8b5cf6' },
  sky: { bg: '#082f49', fg: '#7dd3fc', border: '#0c4a6e', dot: '#0ea5e9' },
  orange: { bg: '#431407', fg: '#fdba74', border: '#7c2d12', dot: '#f97316' },
};
export const toneColors = (tone: Tone, isDark: boolean): ToneColors => (isDark ? DARK_TONES : LIGHT_TONES)[tone];
export const useTone = (tone: Tone): ToneColors => {
  const { isDark } = useAppTheme();
  return toneColors(tone, isDark);
};

export type AdminSurface = ReturnType<typeof makeSurface>;
const makeSurface = (isDark: boolean, colors: AppColors) => ({
  canvas: isDark ? '#020617' : '#f8fafc',
  card: isDark ? '#0f172a' : '#ffffff',
  border: isDark ? '#1e293b' : '#e2e8f0',
  inputBorder: isDark ? '#334155' : '#e2e8f0',
  divider: isDark ? '#1e293b' : '#f1f5f9',
  subtle: isDark ? '#1e293b' : '#f1f5f9',
  muted: isDark ? '#94a3b8' : '#64748b',
  faint: isDark ? '#64748b' : '#94a3b8',
  title: isDark ? '#ffffff' : '#0f172a',
  body: isDark ? '#cbd5e1' : '#334155',
  accent: isDark ? '#34d399' : '#047857',
  primary: '#059669',
  danger: isDark ? '#fb7185' : '#e11d48',
  chipActiveBg: isDark ? '#ffffff' : '#0f172a',
  chipActiveFg: isDark ? '#0f172a' : '#ffffff',
  colors,
  isDark,
});
/** Admin surface colors (matches the website admin's slate scale). */
export const useAdminSurface = (): AdminSurface => {
  const { isDark, colors } = useAppTheme();
  return useMemo(() => makeSurface(isDark, colors), [isDark, colors]);
};

/* ----------------------------------------------------------------------------------------------
 * Page shell
 * -------------------------------------------------------------------------------------------- */

/**
 * Sits directly under the native navigation header (which already shows the title): a one-line
 * description, optional right-aligned actions, and an optional second block (search, tabs).
 * Mirrors the website's PageHeader.
 */
export const ScreenHeader: React.FC<{
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
}> = ({ description, actions, children }) => {
  const s = useAdminSurface();
  return (
    <View style={{ backgroundColor: s.card, borderBottomWidth: 1, borderBottomColor: s.border, paddingHorizontal: 16, paddingVertical: 12, gap: 12 }}>
      {description || actions ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            {typeof description === 'string' ? (
              <Text style={{ fontSize: 13, color: s.muted, lineHeight: 18 }}>{description}</Text>
            ) : description}
          </View>
          {actions ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 }}>{actions}</View> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
};

/** Full-screen loading spinner on the admin canvas color. */
export const LoadingScreen: React.FC = () => {
  const s = useAdminSurface();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: s.canvas }}>
      <ActivityIndicator size="large" color={s.primary} />
    </View>
  );
};

/* ----------------------------------------------------------------------------------------------
 * Cards
 * -------------------------------------------------------------------------------------------- */

export const Card: React.FC<{ children: React.ReactNode; style?: any; padded?: boolean }> = ({ children, style, padded = true }) => {
  const s = useAdminSurface();
  return (
    <View
      style={[
        {
          backgroundColor: s.card,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: s.border,
          padding: padded ? 16 : 0,
          shadowColor: '#0f172a',
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: s.isDark ? 0 : 0.04,
          shadowRadius: 2,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
};

/** Title + description + optional actions at the top of a Card. */
export const CardHeader: React.FC<{
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  style?: ViewStyle;
}> = ({ title, description, actions, style }) => {
  const s = useAdminSurface();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 14 }, style]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: s.title }}>{title}</Text>
        {description ? <Text style={{ marginTop: 2, fontSize: 12.5, color: s.muted, lineHeight: 17 }}>{description}</Text> : null}
      </View>
      {actions ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 }}>{actions}</View> : null}
    </View>
  );
};

export const SectionTitle: React.FC<{
  children: React.ReactNode;
  style?: ViewStyle;
  icon?: IconType;
}> = ({ children, style, icon: Icon }) => {
  const s = useAdminSurface();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 12 }, style]}>
      {Icon ? <Icon size={16} color={s.muted} /> : null}
      <Text style={{ fontSize: 15, fontWeight: '700', color: s.title }}>{children}</Text>
    </View>
  );
};

/** Small uppercase group label, e.g. "Today" above a list section. */
export const GroupLabel: React.FC<{ children: React.ReactNode; color?: string; icon?: IconType; style?: ViewStyle }> = ({ children, color, icon: Icon, style }) => {
  const s = useAdminSurface();
  const c = color ?? s.muted;
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 4, paddingTop: 14, paddingBottom: 8 }, style]}>
      {Icon ? <Icon size={12} color={c} /> : null}
      <Text style={{ fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, color: c }}>{children}</Text>
    </View>
  );
};

export const FieldLabel: React.FC<{ children: React.ReactNode; hint?: string }> = ({ children, hint }) => {
  const inAdmin = useInAdmin();
  const { colors } = useAppTheme();
  const s = useAdminSurface();
  if (!inAdmin) {
    return <Text style={{ fontSize: 13, fontWeight: '700', fontFamily: 'Inter_700Bold', color: colors.slate700, marginBottom: 8, marginTop: 14 }}>{children}</Text>;
  }
  return (
    <View style={{ marginTop: 14, marginBottom: 6 }}>
      <Text style={{ fontSize: 13, fontWeight: '600', color: s.body }}>{children}</Text>
      {hint ? <Text style={{ fontSize: 12, color: s.muted, marginTop: 2, lineHeight: 16 }}>{hint}</Text> : null}
    </View>
  );
};

export const TextField: React.FC<TextInputProps & { style?: TextStyle | ViewStyle | any }> = ({ style, ...props }) => {
  const inAdmin = useInAdmin();
  const { colors } = useAppTheme();
  const s = useAdminSurface();
  const base: TextStyle = inAdmin
    ? { borderWidth: 1, borderColor: s.inputBorder, backgroundColor: s.card, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15, color: s.title }
    : { borderWidth: 1, borderColor: colors.slate200, backgroundColor: colors.white, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14, color: colors.slate900 };
  return <TextInput style={[base, style]} placeholderTextColor={inAdmin ? s.faint : colors.slate400} {...props} />;
};

/** Search input with a leading icon and a clear button. */
export const SearchField: React.FC<{
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  style?: ViewStyle;
}> = ({ value, onChangeText, placeholder = 'Search…', style }) => {
  const s = useAdminSurface();
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          height: 42,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: s.inputBorder,
          backgroundColor: s.canvas,
          paddingHorizontal: 12,
        },
        style,
      ]}
    >
      <Search size={16} color={s.faint} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={s.faint}
        style={{ flex: 1, fontSize: 15, color: s.title, paddingVertical: 0 }}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
      />
      {value ? (
        <TouchableOpacity onPress={() => onChangeText('')} hitSlop={10} accessibilityLabel="Clear search">
          <X size={16} color={s.faint} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

/* ----------------------------------------------------------------------------------------------
 * Buttons & controls
 * -------------------------------------------------------------------------------------------- */

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'orange' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle | any;
  icon?: IconType;
  size?: 'sm' | 'md';
}
export const Button: React.FC<ButtonProps> = ({ label, onPress, variant = 'primary', disabled, loading, style, icon: Icon, size = 'md' }) => {
  const inAdmin = useInAdmin();
  const { colors } = useAppTheme();
  const s = useAdminSurface();

  let bg: string; let fg: string; let border: string | undefined;
  if (inAdmin) {
    bg = variant === 'primary' ? s.primary : variant === 'danger' ? '#e11d48' : variant === 'orange' ? colors.orange500 : variant === 'ghost' ? 'transparent' : s.card;
    fg = variant === 'secondary' ? s.body : variant === 'ghost' ? s.accent : '#ffffff';
    border = variant === 'secondary' ? s.inputBorder : undefined;
  } else {
    bg = variant === 'primary' ? colors.emerald800 : variant === 'danger' ? colors.rose500 : variant === 'orange' ? colors.orange500 : variant === 'ghost' ? 'transparent' : colors.white;
    fg = variant === 'secondary' || variant === 'ghost' ? colors.accentText : colors.white;
    border = variant === 'secondary' ? colors.slate200 : undefined;
  }
  const sm = size === 'sm';
  return (
    <TouchableOpacity
      style={[
        {
          borderRadius: inAdmin ? (sm ? 10 : 12) : 14,
          paddingVertical: sm ? 8 : inAdmin ? 13 : 14,
          paddingHorizontal: sm ? 12 : 16,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: bg,
          borderWidth: border ? 1 : 0,
          borderColor: border,
        },
        (disabled || loading) && { opacity: 0.5 },
        style,
      ]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
      accessibilityRole="button"
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {Icon ? <Icon size={sm ? 15 : 17} color={fg} /> : null}
          <Text
            style={
              inAdmin
                ? { color: fg, fontSize: sm ? 13 : 14.5, fontWeight: '700' }
                : { color: fg, fontSize: 14, fontWeight: '800', fontFamily: 'Inter_800ExtraBold' }
            }
          >
            {label}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

/** Square icon-only button (refresh, add, delete...). */
export const IconButton: React.FC<{
  icon: IconType;
  onPress: () => void;
  label: string;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  size?: number;
}> = ({ icon: Icon, onPress, label, variant = 'secondary', disabled, size = 40 }) => {
  const s = useAdminSurface();
  const red = useTone('red');
  const bg = variant === 'primary' ? s.primary : variant === 'danger' ? red.bg : s.card;
  const fg = variant === 'primary' ? '#ffffff' : variant === 'danger' ? red.fg : s.body;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityRole="button"
      hitSlop={4}
      style={{
        width: size,
        height: size,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: bg,
        borderWidth: variant === 'secondary' ? 1 : 0,
        borderColor: s.inputBorder,
        opacity: disabled ? 0.5 : 1,
      }}
      activeOpacity={0.8}
    >
      <Icon size={Math.round(size * 0.45)} color={fg} />
    </TouchableOpacity>
  );
};

/** Text link-style action (e.g. "View all"). */
export const LinkButton: React.FC<{ label: string; onPress: () => void; icon?: IconType; tone?: 'accent' | 'danger' | 'muted'; disabled?: boolean }> = ({
  label, onPress, icon: Icon, tone = 'accent', disabled,
}) => {
  const s = useAdminSurface();
  const c = tone === 'danger' ? s.danger : tone === 'muted' ? s.body : s.accent;
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 6, opacity: disabled ? 0.4 : 1 }}>
      {Icon ? <Icon size={15} color={c} /> : null}
      <Text style={{ fontSize: 13, fontWeight: '600', color: c }}>{label}</Text>
    </TouchableOpacity>
  );
};

export type TabItem<T extends string> = {
  value: T;
  label: string;
  count?: number;
  /** Color for a small status dot before the label. */
  dot?: string;
  /** Draw the count in amber when inactive, for "needs attention" tabs. */
  highlight?: boolean;
  icon?: IconType;
};

/**
 * Filter / section tabs as wrapping chips, so every tab is always visible (no hidden sideways
 * scrolling) - same as the website's Tabs on phones.
 */
export function Tabs<T extends string>({
  items,
  value,
  onChange,
  style,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (v: T) => void;
  style?: ViewStyle;
}) {
  const s = useAdminSurface();
  const amber = useTone('amber');
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, style]} accessibilityRole="tablist">
      {items.map((item) => {
        const active = item.value === value;
        const Icon = item.icon;
        const fg = active ? s.chipActiveFg : s.body;
        const highlighted = !active && item.highlight && (item.count ?? 0) > 0;
        return (
          <Pressable
            key={item.value}
            onPress={() => onChange(item.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              height: 34,
              paddingHorizontal: 12,
              borderRadius: 999,
              borderWidth: 1,
              backgroundColor: active ? s.chipActiveBg : s.card,
              borderColor: active ? s.chipActiveBg : s.inputBorder,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            {Icon ? <Icon size={14} color={fg} /> : null}
            {item.dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: item.dot }} /> : null}
            <Text style={{ fontSize: 13, fontWeight: '600', color: fg }}>{item.label}</Text>
            {item.count !== undefined ? (
              <View
                style={{
                  minWidth: 20,
                  height: 18,
                  paddingHorizontal: 6,
                  borderRadius: 9,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: active
                    ? s.isDark ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.2)'
                    : highlighted ? amber.bg : s.subtle,
                }}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'], color: active ? s.chipActiveFg : highlighted ? amber.fg : s.muted }}>
                  {item.count}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** A pill-style segmented control, used for time ranges and short list filters. */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  style,
  stretch,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; count?: number; countColor?: string }[];
  style?: ViewStyle;
  /** Make every option share the full width equally. */
  stretch?: boolean;
}) {
  const s = useAdminSurface();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', borderRadius: 10, padding: 3, backgroundColor: s.subtle, alignSelf: stretch ? 'stretch' : 'flex-start' }, style]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={{
              flex: stretch ? 1 : undefined,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
              height: 32,
              paddingHorizontal: 10,
              borderRadius: 8,
              backgroundColor: active ? (s.isDark ? '#020617' : '#ffffff') : 'transparent',
              shadowColor: '#0f172a',
              shadowOffset: { width: 0, height: 1 },
              shadowOpacity: active && !s.isDark ? 0.08 : 0,
              shadowRadius: 2,
              elevation: active && !s.isDark ? 1 : 0,
            }}
          >
            <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '600', color: active ? s.title : s.muted }}>{o.label}</Text>
            {o.count !== undefined ? (
              <Text style={{ fontSize: 12, fontWeight: '600', color: o.countColor ?? s.faint, fontVariant: ['tabular-nums'] }}>{o.count}</Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** On/off switch drawn like the website's switchInputClass. */
export const Switch: React.FC<{ value: boolean; onValueChange: (v: boolean) => void; disabled?: boolean; accessibilityLabel?: string }> = ({
  value, onValueChange, disabled, accessibilityLabel,
}) => {
  const s = useAdminSurface();
  const x = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(x, { toValue: value ? 1 : 0, duration: 150, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [value, x]);
  return (
    <Pressable
      onPress={() => !disabled && onValueChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      style={{ width: 44, height: 26, borderRadius: 13, padding: 3, backgroundColor: value ? '#10b981' : s.isDark ? '#475569' : '#cbd5e1', opacity: disabled ? 0.5 : 1 }}
    >
      <Animated.View
        style={{
          width: 20,
          height: 20,
          borderRadius: 10,
          backgroundColor: '#ffffff',
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.15,
          shadowRadius: 2,
          elevation: 2,
          transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, 18] }) }],
        }}
      />
    </Pressable>
  );
};

interface SwitchRowProps {
  label: string;
  value: boolean;
  onToggle: () => void;
  description?: string;
  disabled?: boolean;
}
/** A labeled row with a switch on the right. */
export const ToggleRow: React.FC<SwitchRowProps> = ({ label, value, onToggle, description, disabled }) => {
  const s = useAdminSurface();
  return (
    <Pressable
      onPress={() => !disabled && onToggle()}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: s.title }}>{label}</Text>
        {description ? <Text style={{ fontSize: 12.5, color: s.muted, marginTop: 2, lineHeight: 17 }}>{description}</Text> : null}
      </View>
      <Switch value={value} onValueChange={() => onToggle()} disabled={disabled} accessibilityLabel={label} />
    </Pressable>
  );
};

/* ----------------------------------------------------------------------------------------------
 * Badges
 * -------------------------------------------------------------------------------------------- */

export const Badge: React.FC<{ tone?: Tone; dot?: boolean; children: React.ReactNode; style?: ViewStyle }> = ({ tone = 'neutral', dot, children, style }) => {
  const c = useTone(tone);
  return (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: c.bg, borderWidth: 1, borderColor: c.border },
        style,
      ]}
    >
      {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.dot }} /> : null}
      <Text style={{ fontSize: 11.5, fontWeight: '600', color: c.fg }} numberOfLines={1}>{children}</Text>
    </View>
  );
};

/** One distinct color per order status, so statuses can be told apart at a glance. */
export const ORDER_STATUS_TONE: Record<string, Tone> = {
  Pending: 'amber',
  Processing: 'blue',
  Shipped: 'violet',
  Delivered: 'green',
  Cancelled: 'red',
  Returned: 'neutral',
};
/** Hex equivalents of ORDER_STATUS_TONE, for charts and dots. */
export const ORDER_STATUS_HEX: Record<string, string> = {
  Pending: '#f59e0b',
  Processing: '#3b82f6',
  Shipped: '#8b5cf6',
  Delivered: '#10b981',
  Cancelled: '#f43f5e',
  Returned: '#94a3b8',
};

export const OrderStatusBadge: React.FC<{ status: string }> = ({ status }) => (
  <Badge tone={ORDER_STATUS_TONE[status] ?? 'neutral'} dot>{status}</Badge>
);

export const PaymentStatusBadge: React.FC<{ status?: string }> = ({ status }) => {
  const st = status ?? 'unpaid';
  const tone: Tone = st === 'paid' ? 'green' : st === 'failed' ? 'red' : 'neutral';
  return <Badge tone={tone}>{st.charAt(0).toUpperCase() + st.slice(1)}</Badge>;
};

// Used by customer screens (order history/detail) - kept as-is so their look doesn't change.
export const getStatusPalette = (colors: AppColors): Record<string, { bg: string; fg: string }> => ({
  Pending: { bg: colors.amber50, fg: colors.amber800 },
  Processing: { bg: colors.orange50, fg: colors.orange800 },
  Shipped: { bg: colors.lime50, fg: colors.lime700 },
  Delivered: { bg: colors.emerald50, fg: colors.accentText },
  Cancelled: { bg: colors.rose50, fg: colors.rose600 },
  Returned: { bg: colors.slate100, fg: colors.slate700 },
  pending: { bg: colors.amber50, fg: colors.amber800 },
  approved: { bg: colors.emerald50, fg: colors.accentText },
  rejected: { bg: colors.rose50, fg: colors.rose600 },
  new: { bg: colors.amber50, fg: colors.amber800 },
  replied: { bg: colors.emerald50, fg: colors.accentText },
  paid: { bg: colors.emerald50, fg: colors.accentText },
  unpaid: { bg: colors.amber50, fg: colors.amber800 },
  failed: { bg: colors.rose50, fg: colors.rose600 },
  active: { bg: colors.emerald50, fg: colors.accentText },
  inactive: { bg: colors.slate100, fg: colors.slate700 },
});
export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const { colors } = useAppTheme();
  const palette = getStatusPalette(colors)[status] ?? { bg: colors.slate100, fg: colors.slate700 };
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.badgeText, { color: palette.fg }]}>{status}</Text>
    </View>
  );
};

/** Small numeric pill (unread counts). */
export const CountPill: React.FC<{ count: number; tone?: 'green' | 'red' | 'amber' }> = ({ count, tone = 'green' }) => {
  const bg = tone === 'red' ? '#f43f5e' : tone === 'amber' ? '#f59e0b' : '#059669';
  return (
    <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
};

/** Round initials avatar. */
export const Avatar: React.FC<{ name: string; size?: number; tone?: Tone }> = ({ name, size = 40, tone = 'green' }) => {
  const c = useTone(tone);
  const initials = (name || '').trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('') || '?';
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: c.fg, fontSize: Math.round(size * 0.36), fontWeight: '700' }}>{initials}</Text>
    </View>
  );
};

/** Colored rounded-square icon chip. */
export const IconChip: React.FC<{ icon: IconType; tone?: Tone; size?: number; round?: boolean }> = ({ icon: Icon, tone = 'green', size = 36, round }) => {
  const c = useTone(tone);
  return (
    <View style={{ width: size, height: size, borderRadius: round ? size / 2 : 10, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon size={Math.round(size * 0.46)} color={c.fg} />
    </View>
  );
};

/* ----------------------------------------------------------------------------------------------
 * Data display
 * -------------------------------------------------------------------------------------------- */

/**
 * Empty state. New screens pass icon/title/description; older callers pass `label` and get the
 * same look with just a line of muted text.
 */
export const EmptyState: React.FC<{
  label?: string;
  icon?: IconType;
  title?: string;
  description?: string;
  action?: React.ReactNode;
  compact?: boolean;
}> = ({ label, icon: Icon, title, description, action, compact }) => {
  const s = useAdminSurface();
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingVertical: compact ? 24 : 56 }}>
      {Icon ? (
        <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: s.subtle, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
          <Icon size={20} color={s.faint} />
        </View>
      ) : null}
      <Text style={{ fontSize: title ? 14 : 13, fontWeight: '600', color: title ? s.title : s.faint, textAlign: 'center' }}>{title ?? label}</Text>
      {description ? <Text style={{ marginTop: 4, fontSize: 13, color: s.muted, textAlign: 'center', maxWidth: 300, lineHeight: 18 }}>{description}</Text> : null}
      {action ? <View style={{ marginTop: 16 }}>{action}</View> : null}
    </View>
  );
};

export const RowBetween: React.FC<{ children: React.ReactNode; style?: ViewStyle }> = ({ children, style }) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, style]}>{children}</View>
);

/** Label/value line used in detail cards. */
export const InfoRow: React.FC<{ label: string; value: React.ReactNode; strong?: boolean; last?: boolean }> = ({ label, value, strong, last }) => {
  const s = useAdminSurface();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, paddingVertical: 9, borderBottomWidth: last ? 0 : 1, borderBottomColor: s.divider }}>
      <Text style={{ fontSize: 13, color: s.muted }}>{label}</Text>
      {typeof value === 'string' || typeof value === 'number' ? (
        <Text style={{ flex: 1, textAlign: 'right', fontSize: 13.5, fontWeight: strong ? '700' : '500', color: s.title, fontVariant: ['tabular-nums'] }}>{value}</Text>
      ) : (
        <View style={{ flexShrink: 1, alignItems: 'flex-end' }}>{value}</View>
      )}
    </View>
  );
};

/** Thin horizontal progress bar. */
export const ProgressBar: React.FC<{ percent: number; color?: string; height?: number }> = ({ percent, color = '#10b981', height = 6 }) => {
  const s = useAdminSurface();
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: s.subtle, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(100, percent))}%`, height: '100%', borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
};

/* ----------------------------------------------------------------------------------------------
 * KPI stat card
 * -------------------------------------------------------------------------------------------- */

const AnimatedPolyline = Animated.createAnimatedComponent(Polyline);
const AnimatedPolygon = Animated.createAnimatedComponent(Polygon);
const SPARK_W = 100;
const SPARK_H = 28;

/**
 * A KPI tile: label, big number (counts up), an honest comparison against the previous period,
 * and an optional sparkline drawn from real daily values. Same neutral style as the website's
 * StatCard - the number is the hero, not the card's background color.
 */
export const StatCard: React.FC<{
  label: string;
  value: number;
  icon: IconType;
  formatValue?: (n: number) => string;
  trendPercent?: number | null;
  trendLabel?: string;
  hint?: string;
  sparkline?: number[];
  style?: ViewStyle;
}> = ({ label, value, icon: Icon, formatValue, trendPercent, trendLabel = 'vs prev. 7 days', hint, sparkline, style }) => {
  const s = useAdminSurface();
  const green = useTone('green');
  const displayValue = useCountUp(value, true);
  const lineProgress = useRef(new Animated.Value(0)).current;
  const areaOpacity = useRef(new Animated.Value(0)).current;

  const { points, area, length } = useMemo(() => {
    if (!sparkline || sparkline.length < 2 || !sparkline.some((v) => v > 0)) return { points: '', area: '', length: 0 };
    const max = Math.max(...sparkline) || 1;
    const pts = sparkline.map((v, i) => [(i / (sparkline.length - 1)) * SPARK_W, SPARK_H - (v / max) * (SPARK_H - 3) - 1.5] as const);
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const line = pts.map(([x, y]) => `${x},${y}`).join(' ');
    return { points: line, area: `0,${SPARK_H} ${line} ${SPARK_W},${SPARK_H}`, length: len };
  }, [sparkline]);

  useEffect(() => {
    lineProgress.setValue(0);
    areaOpacity.setValue(0);
    Animated.timing(lineProgress, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    Animated.timing(areaOpacity, { toValue: 1, duration: 600, delay: 300, useNativeDriver: false }).start();
  }, [points, lineProgress, areaOpacity]);

  const hasTrend = trendPercent !== undefined && trendPercent !== null;
  const up = (trendPercent ?? 0) >= 0;

  return (
    <View style={[{ flexGrow: 1, flexBasis: '46%', minWidth: 0, backgroundColor: s.card, borderRadius: 16, borderWidth: 1, borderColor: s.border, padding: 14 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6 }}>
        <Text style={{ flex: 1, fontSize: 12, fontWeight: '500', color: s.muted, lineHeight: 16 }}>{label}</Text>
        <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: green.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={15} color={green.fg} />
        </View>
      </View>
      <Text
        style={{ marginTop: 6, fontSize: 20, fontWeight: '700', letterSpacing: -0.4, color: s.title, fontVariant: ['tabular-nums'] }}
        adjustsFontSizeToFit
        numberOfLines={1}
        minimumFontScale={0.6}
      >
        {formatValue ? formatValue(displayValue) : displayValue.toLocaleString()}
      </Text>
      <View style={{ marginTop: 3, minHeight: 16, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 5 }}>
        {hasTrend ? (
          <Text style={{ fontSize: 11.5, fontWeight: '700', color: up ? (s.isDark ? '#34d399' : '#059669') : s.danger }}>
            {up ? '↑' : '↓'} {Math.abs(trendPercent!).toFixed(0)}%
          </Text>
        ) : null}
        {hasTrend ? <Text style={{ fontSize: 11.5, color: s.faint }}>{trendLabel}</Text> : null}
        {!hasTrend && hint ? <Text style={{ fontSize: 11.5, color: s.muted, lineHeight: 15 }}>{hint}</Text> : null}
      </View>
      {hasTrend && hint ? <Text style={{ fontSize: 11.5, color: s.muted, lineHeight: 15 }}>{hint}</Text> : null}
      {points ? (
        <Svg width="100%" height={30} viewBox={`0 0 ${SPARK_W} ${SPARK_H}`} preserveAspectRatio="none" style={{ marginTop: 8 }}>
          <AnimatedPolygon points={area} fill="rgba(16,185,129,0.14)" stroke="none" opacity={areaOpacity as any} />
          <AnimatedPolyline
            points={points}
            fill="none"
            stroke="#10b981"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={`${length},${length}`}
            strokeDashoffset={lineProgress.interpolate({ inputRange: [0, 1], outputRange: [length, 0] }) as any}
            vectorEffect="non-scaling-stroke"
          />
        </Svg>
      ) : null}
    </View>
  );
};

/* ----------------------------------------------------------------------------------------------
 * Bottom sheet dialog
 * -------------------------------------------------------------------------------------------- */

/**
 * A dialog that slides up from the bottom - the phone version of the website's modals (which are
 * also bottom sheets on small screens). Title row with a close button, scrollable body, and an
 * optional pinned footer for the primary actions. Tapping the dimmed backdrop closes it.
 */
export const Sheet: React.FC<{
  visible: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}> = ({ visible, onClose, title, description, children, footer }) => {
  const s = useAdminSurface();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(15,23,42,0.5)' }]} onPress={onClose} accessibilityLabel="Close" />
          <View
            style={{
              maxHeight: '90%',
              backgroundColor: s.card,
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              borderWidth: 1,
              borderBottomWidth: 0,
              borderColor: s.border,
              paddingBottom: Math.max(insets.bottom, 12),
            }}
          >
            <View style={{ alignItems: 'center', paddingTop: 8 }}>
              <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: s.isDark ? '#334155' : '#e2e8f0' }} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: s.divider }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 17, fontWeight: '700', color: s.title }}>{title}</Text>
                {description ? <Text style={{ fontSize: 13, color: s.muted, marginTop: 2, lineHeight: 18 }}>{description}</Text> : null}
              </View>
              <TouchableOpacity
                onPress={onClose}
                accessibilityLabel="Close"
                hitSlop={8}
                style={{ width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: s.subtle }}
              >
                <X size={18} color={s.muted} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16 }} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
            {footer ? (
              <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 1, borderTopColor: s.divider }}>{footer}</View>
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

/* ----------------------------------------------------------------------------------------------
 * Date & money helpers shared by admin lists
 * -------------------------------------------------------------------------------------------- */

/** "12 Nov" this year, "12 Nov 2025" otherwise. */
export const shortDate = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: sameYear ? undefined : 'numeric' });
};

/** "Just now", "5m ago", "3h ago", "Yesterday 14:05", "Mon 09:12", "12 Nov". */
export const timeAgo = (iso?: string | number | null) => {
  if (!iso) return '';
  const t = typeof iso === 'number' ? iso : new Date(iso).getTime();
  if (!t || isNaN(t)) return '';
  const d = new Date(t);
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
  const startOfYesterday = startOfToday.getTime() - 86_400_000;
  const startOfWeek = startOfToday.getTime() - 6 * 86_400_000;
  const mins = Math.floor((Date.now() - t) / 60000);
  const hhmm = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  if (t >= startOfToday.getTime()) return `${Math.floor(mins / 60)}h ago`;
  if (t >= startOfYesterday) return `Yesterday ${hhmm}`;
  if (t >= startOfWeek) return `${d.toLocaleDateString('en-GB', { weekday: 'short' })} ${hhmm}`;
  return shortDate(d.toISOString());
};

/** Day bucket label for grouped lists: Today / Yesterday / This week / Earlier. */
export const dayGroup = (t: number) => {
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
  const st = startOfToday.getTime();
  if (t >= st) return 'Today';
  if (t >= st - 86_400_000) return 'Yesterday';
  if (t >= st - 6 * 86_400_000) return 'This week';
  return t > 0 ? 'Earlier' : 'Undated';
};

export const formatRwf = (value: number) => `RWF ${Math.round(value).toLocaleString()}`;

const styles = StyleSheet.create({
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  badgeText: { fontSize: 10.5, fontWeight: '800', fontFamily: 'Inter_800ExtraBold', textTransform: 'capitalize' },
});
