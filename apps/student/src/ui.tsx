import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, type ComponentRef } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { addMonths, uz } from '@edex/shared';
import { Dots } from './loaders';
import { c } from './theme';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function Screen({ children, scroll = true }: { children: React.ReactNode; scroll?: boolean }) {
  return scroll ? (
    <ScrollView showsVerticalScrollIndicator={false} style={s.screen} contentContainerStyle={s.screenInner} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  ) : (
    <View style={[s.screen, s.screenInner, { flex: 1 }]}>{children}</View>
  );
}

export function Title({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={s.titleRow}>
      <Text style={s.title} numberOfLines={1}>
        {children}
      </Text>
      {right}
    </View>
  );
}

export function Card({ children, style, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (!onPress) return <View style={[s.card, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.card, style, pressed && { opacity: 0.75 }]}>
      {children}
    </Pressable>
  );
}

export function Btn({
  label,
  onPress,
  disabled,
  variant = 'primary',
  icon,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
  icon?: IconName;
}) {
  const v = { primary: [c.brand600, c.white], secondary: [c.white, c.ink], danger: [c.alert50, c.alert600] }[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [s.btn, { backgroundColor: v[0] }, variant === 'secondary' && s.btnBorder, (pressed || disabled) && { opacity: 0.6 }]}
    >
      {icon && <Ionicons name={icon} size={18} color={v[1]} />}
      <Text style={[s.btnText, { color: v[1] }]}>{label}</Text>
    </Pressable>
  );
}

/** Faqat ikonkali dumaloq tugma (matn — ekran o'quvchi uchun accessibilityLabel). Masalan maydon yonidagi «Yuborish». */
export function IconBtn({ icon, label, onPress, disabled, busy }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; busy?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      hitSlop={6}
      style={({ pressed }) => [{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brand600 }, (pressed || disabled) && { opacity: 0.5 }]}
    >
      {busy ? <Dots color={c.white} /> : <Ionicons name={icon} size={20} color={c.white} />}
    </Pressable>
  );
}

export function Avatar({ name, uri, size = 48 }: { name: string; uri?: string | null; size?: number }) {
  const initials = name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2.4, backgroundColor: c.sand100 }} />
  ) : (
    <View style={[s.avatar, { width: size, height: size, borderRadius: size / 3 }]}>
      <Text style={[s.avatarText, { fontSize: size / 2.6 }]}>{initials}</Text>
    </View>
  );
}

export function Segmented<K extends string>({ items, value, onChange }: { items: { key: K; label: string; icon?: IconName }[]; value: K; onChange: (k: K) => void }) {
  // tanlangani ekrandan tashqarida qolmasin (masalan, tab boshqa tugmadan ochilganda)
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const xs = useRef<Partial<Record<K, number>>>({});
  const show = (animated: boolean) => {
    const x = xs.current[value];
    if (x !== undefined) scroll.current?.scrollTo({ x: Math.max(0, x - 48), animated });
  };
  useEffect(() => show(true), [value]);
  return (
    <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.seg}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable
            key={it.key}
            onLayout={(e) => {
              xs.current[it.key] = e.nativeEvent.layout.x;
              if (on) show(false);
            }}
            onPress={() => onChange(it.key)}
            style={[s.segItem, on && s.segOn]}
            accessibilityState={{ selected: on }}
          >
            {it.icon && <Ionicons name={it.icon} size={18} color={on ? c.white : c.ink} />}
            <Text style={[s.segText, on && { color: c.white }]}>{it.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const shift = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const fmt = (date: string) => `${uz.weekdaysShort[((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1]}, ${Number(date.slice(8))}-${['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'][Number(date.slice(5, 7)) - 1]}`;

/** Kun tanlash: ‹ Du, 30-noy › (kelajakka o'tmaydi) */
export function DateStepper({ value, onChange, max }: { value: string; onChange: (d: string) => void; max?: string }) {
  const next = shift(value, 1);
  return (
    <View style={s.stepper}>
      <Pressable hitSlop={10} onPress={() => onChange(shift(value, -1))}>
        <Ionicons name="chevron-back" size={22} color={c.brand700} />
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name="calendar-outline" size={18} color={c.brand700} />
        <Text style={s.stepperText}>{fmt(value)}</Text>
      </View>
      <Pressable hitSlop={10} disabled={!!max && next > max} onPress={() => onChange(next)}>
        <Ionicons name="chevron-forward" size={22} color={max && next > max ? c.sand300 : c.brand700} />
      </Pressable>
    </View>
  );
}

const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
export const monthName = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

export function MonthStepper({ value, onChange, max }: { value: string; onChange: (m: string) => void; max?: string }) {
  const next = addMonths(value, 1);
  return (
    <View style={s.stepper}>
      <Pressable hitSlop={10} onPress={() => onChange(addMonths(value, -1))}>
        <Ionicons name="chevron-back" size={22} color={c.brand700} />
      </Pressable>
      <Text style={s.stepperText}>{monthName(value)}</Text>
      <Pressable hitSlop={10} disabled={!!max && next > max} onPress={() => onChange(next)}>
        <Ionicons name="chevron-forward" size={22} color={max && next > max ? c.sand300 : c.brand700} />
      </Pressable>
    </View>
  );
}

/** Bo'sh holat: brend rangidagi rasm (kartalar to'plami + mavzu ikonkasi) va matn. */
export function Empty({ icon = 'search-outline', text, hint }: { icon?: IconName; text: string; hint?: string }) {
  return (
    <View style={s.empty}>
      <View style={{ width: 150, height: 108, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ position: 'absolute', width: 132, height: 92, borderRadius: 46, backgroundColor: c.brand50 }} />
        <View style={{ position: 'absolute', bottom: 2, width: 96, height: 10, borderRadius: 5, backgroundColor: c.sand200, opacity: 0.7 }} />
        <View style={[st.emptyCard, { transform: [{ rotate: '-8deg' }, { translateX: -10 }] }]} />
        <View style={[st.emptyCard, { transform: [{ rotate: '6deg' }, { translateX: 8 }], borderColor: c.sand300 }]}>
          <View style={{ width: 34, height: 5, borderRadius: 3, backgroundColor: c.sand200 }} />
          <View style={{ width: 24, height: 5, borderRadius: 3, backgroundColor: c.sand100, marginTop: 6 }} />
        </View>
        <View style={{ position: 'absolute', top: 6, right: 14, width: 9, height: 9, borderRadius: 5, backgroundColor: c.brand500 }} />
        <View style={{ position: 'absolute', top: 16, left: 14, width: 7, height: 7, borderRadius: 4, backgroundColor: '#f6c96a' }} />
        <View style={st.emptyBadge}>
          <Ionicons name={icon} size={20} color={c.white} />
        </View>
      </View>
      <Text style={{ fontFamily: 'Onest_600SemiBold', fontSize: 15, color: c.ink, textAlign: 'center' }}>{text}</Text>
      {!!hint && <Text style={[s.muted, { fontSize: 12, textAlign: 'center' }]}>{hint}</Text>}
    </View>
  );
}

const st = StyleSheet.create({
  emptyCard: { position: 'absolute', width: 70, height: 56, borderRadius: 12, backgroundColor: c.white, borderWidth: 2, borderColor: c.sand200, padding: 12 },
  emptyBadge: {
    position: 'absolute',
    right: 22,
    bottom: 10,
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: c.brand600,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: c.brand700,
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
});

export { Dots, Loading, Skeleton } from './loaders';

export function ErrorBox({ error }: { error?: unknown }) {
  if (!error) return null;
  return <Text style={s.error}>{error instanceof Error ? error.message : uz.errors.unknown}</Text>;
}

// Tasdiq va xabarlar — feedback.tsx (tizim Alert'i o'rniga)
export { ask, notice } from './feedback';

export function Badge({ text, tone = 'brand' }: { text: string; tone?: 'brand' | 'alert' | 'amber' | 'muted' }) {
  const t = { brand: [c.brand50, c.brand700], alert: [c.alert50, c.alert600], amber: [c.amber50, c.amber600], muted: [c.sand100, c.inkMuted] }[tone];
  return (
    <View style={[s.badge, { backgroundColor: t[0], alignSelf: 'flex-start' }]}>
      <Text style={[s.badgeText, { color: t[1] }]}>{text}</Text>
    </View>
  );
}

export function IconBadge({ icon, text, tone = 'brand' }: { icon: IconName; text: string; tone?: 'brand' | 'amber' }) {
  const [bg, fg] = tone === 'amber' ? [c.amber50, c.amber600] : [c.brand50, c.brand700];
  return (
    <View style={[s.badge, { backgroundColor: bg, flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
      <Ionicons name={icon} size={12} color={fg} />
      <Text style={[s.badgeText, { color: fg }]}>{text}</Text>
    </View>
  );
}

/** Brend belgisi (ilova ikonkasi) */
export function Logo({ size = 64 }: { size?: number }) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return <Image source={require('../assets/icon.png')} style={{ width: size, height: size, borderRadius: size * 0.28 }} />;
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.sand50 },
  // pastda suzuvchi menyu bor — kontent uning ostida qolmasin
  screenInner: { padding: 16, gap: 12, paddingBottom: 32 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { fontSize: 30, fontFamily: 'Marcellus_400Regular', color: c.ink, flexShrink: 1 },
  h2: { fontSize: 22, fontFamily: 'Marcellus_400Regular', color: c.ink, flexShrink: 1 },
  card: { backgroundColor: c.white, borderRadius: 24, padding: 16, borderWidth: 1, borderColor: c.sand200, gap: 6, shadowColor: c.brand700, shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  name: { fontSize: 16, fontFamily: 'Onest_600SemiBold', color: c.ink, flexShrink: 1, minWidth: 0 },
  muted: { color: c.inkMuted, fontSize: 14, fontFamily: 'Onest_400Regular' },
  label: { fontSize: 14, fontFamily: 'Onest_500Medium', color: c.ink, marginTop: 4 },
  input: { minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: c.sand200, paddingHorizontal: 14, fontSize: 16, fontFamily: 'Onest_400Regular', backgroundColor: c.white, color: c.ink },
  error: { fontFamily: 'Onest_400Regular', backgroundColor: c.alert50, color: c.alert600, padding: 10, borderRadius: 12, overflow: 'hidden' },
  btn: { minHeight: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  btnBorder: { borderWidth: 1, borderColor: c.sand200 },
  btnText: { fontSize: 16, fontFamily: 'Onest_700Bold' },
  avatar: { backgroundColor: c.brand50, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: c.brand700, fontFamily: 'Onest_700Bold' },
  seg: { gap: 8 },
  segItem: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 1, borderColor: c.sand200, backgroundColor: c.white },
  segOn: { backgroundColor: c.brand600, borderColor: c.brand600 },
  segText: { fontFamily: 'Onest_600SemiBold', color: c.ink },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.white, borderRadius: 16, borderWidth: 1, borderColor: c.sand200, paddingHorizontal: 14, minHeight: 48 },
  stepperText: { fontSize: 16, fontFamily: 'Onest_600SemiBold', color: c.ink },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 28, paddingHorizontal: 16 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 12, fontFamily: 'Onest_700Bold' },
});
