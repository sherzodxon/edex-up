/**
 * Bayram bezagi (ikkala ilovada bir xil nusxa): bosh sahifada tabrik kartasi va ilova ochilganda bir marta uchib o'tadigan bezak.
 * Bayramlar va ranglar — `@edex/shared` utils/festival.ts, bugungisini server aytadi.
 */
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Text, useWindowDimensions, View } from 'react-native';
import { FESTIVALS, uz, type FestivalIcon, type FestivalToday } from '@edex/shared';
import { api } from './api';
import { c } from './theme';
import { s, type IconName } from './ui';

const ICONS: Record<FestivalIcon, IconName> = { snow: 'snow', flower: 'flower', star: 'star', moon: 'moon', book: 'book', school: 'school' };

function useFestival() {
  const { data } = useQuery({ queryKey: ['festival'], queryFn: () => api.get<FestivalToday>('/me/festival'), staleTime: 60 * 60_000 });
  return data?.id && FESTIVALS[data.id] ? { message: data.message ?? uz.festival[data.id], ...FESTIVALS[data.id] } : null;
}

export function FestiveCard() {
  const f = useFestival();
  if (!f) return null;
  const { title, text } = f.message;
  return (
    <View style={{ backgroundColor: f.card, borderRadius: 24, overflow: 'hidden', paddingHorizontal: 18, paddingTop: f.fall.length ? 24 : 18, paddingBottom: 18 }}>
      {f.fall.length > 0 && (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, borderTopWidth: 2, borderTopColor: 'rgba(255,255,255,0.25)' }}>
          {Array.from({ length: 10 }, (_, i) => (
            <View key={i} style={{ width: 8, height: 10, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: f.fall[i % f.fall.length] }} />
          ))}
        </View>
      )}
      <Ionicons name={ICONS[f.icon]} size={120} color={c.white} style={{ position: 'absolute', right: -20, bottom: -30, opacity: 0.15 }} />
      <Text style={[s.h2, { color: c.white, paddingRight: 56 }]}>{title}</Text>
      <Text style={[s.muted, { color: c.white, opacity: 0.88, marginTop: 4, paddingRight: 56 }]}>{text}</Text>
    </View>
  );
}

// ilova ochilganda bir marta: bosh sahifaga har qaytganda takrorlanmaydi
let played = false;
const PIECES = 22;

function Piece({ icon, color, width, height }: { icon: IconName; color: string; width: number; height: number }) {
  const v = useRef(new Animated.Value(0)).current;
  const [p] = useState(() => ({ left: Math.random() * width, size: 12 + Math.random() * 12, delay: Math.random() * 7000, duration: 8000 + Math.random() * 4000, drift: Math.random() * 100 - 50 }));
  useEffect(() => {
    const fall = Animated.timing(v, { toValue: 1, delay: p.delay, duration: p.duration, easing: Easing.linear, useNativeDriver: true });
    fall.start();
    return () => fall.stop();
  }, [v, p]);
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: p.left,
        opacity: v.interpolate({ inputRange: [0, 0.1, 0.8, 1], outputRange: [0, 0.85, 0.85, 0] }),
        transform: [
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-30, height] }) },
          { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, p.drift] }) },
          { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '260deg'] }) },
        ],
      }}
    >
      <Ionicons name={icon} size={p.size} color={color} />
    </Animated.View>
  );
}

/** Ekran ustidan uchadigan bezak: bosishga xalaqit bermaydi, «Harakatni kamaytirish» yoqilgan bo'lsa chiqmaydi. */
export function FestiveFall() {
  const f = useFestival();
  const { width, height } = useWindowDimensions();
  const [on, setOn] = useState(false);
  const calm = !f || f.fall.length === 0;
  useEffect(() => {
    if (calm || played) return;
    let dead = false;
    let timer: ReturnType<typeof setTimeout>;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (dead || reduce) return;
      played = true;
      setOn(true);
      timer = setTimeout(() => setOn(false), 19_000); // eng uzuni: 7 s kechikish + 12 s tushish
    });
    return () => {
      dead = true;
      clearTimeout(timer);
    };
  }, [calm]);
  if (!on || !f) return null;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden', pointerEvents: 'none' }}>
      {Array.from({ length: PIECES }, (_, i) => (
        <Piece key={i} icon={ICONS[f.falling]} color={f.fall[i % f.fall.length]} width={width} height={height} />
      ))}
    </View>
  );
}
