import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { c } from './theme';
import { Card, s, type IconName } from './ui';

// Ikkala ilovada bir xil nusxa — faqat shrift farq qiladi
const BOLD = 'Faustina_700Bold';
const HEAVY = 'Faustina_800ExtraBold';
const TONE = { brand: [c.brand50, c.brand600], amber: [c.amber50, c.amber600], alert: [c.alert50, c.alert600] } as const;
export type StatTone = keyof typeof TONE;

/** Ulush bo'yicha rang: ≥80% yaxshi, ≥60% o'rta, qolgani past */
export const shareTone = (share: number): StatTone => (share >= 0.8 ? 'brand' : share >= 0.6 ? 'amber' : 'alert');

/**
 * Statistika kartasi: raqam yolg'iz turmaydi — ulush chizig'i (`share` 0..1) yoki izoh (`hint`) bilan.
 * `hero` — ekrandagi bitta asosiy raqam, to'q fonda. `right` — sarlavha yonidagi tugma.
 */
export function StatCard({
  icon,
  label,
  value,
  tone = 'brand',
  hint,
  share,
  hero,
  size = hero ? 32 : 24,
  right,
  onPress,
  children,
}: {
  icon: IconName;
  label: string;
  value: string | number;
  tone?: StatTone;
  hint?: string;
  share?: number | null;
  hero?: boolean;
  size?: number;
  right?: ReactNode;
  onPress?: () => void;
  children?: ReactNode;
}) {
  const [bg, fg] = TONE[tone];
  const dark = tone === 'alert' ? c.alert600 : c.brand600;
  return (
    <Card onPress={onPress} style={[{ flex: 1, gap: 8, overflow: 'hidden' }, hero ? { backgroundColor: dark, borderColor: dark } : { backgroundColor: bg, borderColor: bg }]}>
      <View style={{ position: 'absolute', right: -18, bottom: -22, opacity: hero ? 0.14 : 0.1, transform: [{ rotate: '-12deg' }] }} pointerEvents="none">
        <Ionicons name={icon} size={96} color={hero ? c.white : fg} />
      </View>
      <View style={[s.row, { gap: 8 }]}>
        <View style={{ width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: hero ? '#ffffff2e' : fg }}>
          <Ionicons name={icon} size={17} color={c.white} />
        </View>
        <Text style={{ flex: 1, fontFamily: BOLD, fontSize: 13, color: hero ? '#ffffffe6' : c.inkMuted }} numberOfLines={2}>
          {label}
        </Text>
        {right}
      </View>
      <Text style={{ fontFamily: HEAVY, fontSize: size, color: hero ? c.white : c.ink }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {share != null && (
        <View style={{ height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: hero ? '#ffffff40' : c.sand200 }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: hero ? c.white : fg, width: `${Math.min(100, Math.max(0, share * 100))}%` }} />
        </View>
      )}
      {!!hint && <Text style={[s.muted, { fontSize: 12 }, hero && { color: '#ffffffe6' }]}>{hint}</Text>}
      {children}
    </Card>
  );
}
