/**
 * AI xabarlari uchun harakat (ikkala ilovada bir xil nusxa): yulduzcha loader, matnning chapdan o'ngga yozilishi,
 * bloklarning ketma-ket chiqishi. Bir xabar ilova ochiq turganda bir marta yoziladi. «Harakatni kamaytirish» yoqilgan bo'lsa — darhol.
 */
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { c } from './theme';

const GOLD = '#FFC83D';
let reduceMotion = false;
void AccessibilityInfo.isReduceMotionEnabled().then((v) => (reduceMotion = v));
const seen = new Set<string>();

function Twinkle({ size, delay, color, style }: { size: number; delay: number; color: string; style: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    if (!reduceMotion) loop.start();
    return () => loop.stop();
  }, [v, delay]);
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });
  const rotate = v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] });
  const opacity = v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] });
  return (
    <Animated.View style={[{ position: 'absolute', opacity, transform: [{ scale }, { rotate }] }, style]}>
      <Ionicons name="sparkles" size={size} color={color} />
    </Animated.View>
  );
}

/** «AI o'ylayapti»: miltillovchi yulduzchalar va sekin «nafas oluvchi» yozuv */
export function AiLoader({ label }: { label: string }) {
  const pulse = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.5, duration: 900, useNativeDriver: true }),
      ]),
    );
    if (!reduceMotion) loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 28, height: 28 }}>
        <Twinkle size={18} delay={0} color={c.brand600} style={{ left: 4, top: 6 }} />
        <Twinkle size={10} delay={350} color={GOLD} style={{ right: 0, top: 0 }} />
        <Twinkle size={8} delay={700} color={c.brand500} style={{ left: 0, bottom: 0 }} />
      </View>
      <Animated.Text style={{ opacity: pulse, fontFamily: 'Faustina_600SemiBold', fontSize: 14, color: c.brand700 }}>{label}</Animated.Text>
    </View>
  );
}

/** Matnni chapdan o'ngga yozadi (≤ maxMs). `id` — xabar kaliti. */
export function useTyped(id: string, text: string, maxMs = 2200) {
  const [n, setN] = useState(text.length);
  useEffect(() => {
    if (reduceMotion || seen.has(id)) return setN(text.length);
    const ms = Math.min(maxMs, Math.max(500, text.length * 18));
    const t0 = Date.now();
    setN(0);
    const timer = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / ms);
      setN(Math.round(text.length * k));
      if (k >= 1) {
        clearInterval(timer);
        seen.add(id); // tugagach — effekt qayta ishga tushsa ham yozish to'xtamaydi
      }
    }, 33);
    return () => clearInterval(timer);
  }, [id, text, maxMs]);
  return { shown: text.slice(0, n), done: n >= text.length };
}

/** Yozilayotgan matn; `render` bo'lsa (masalan Markdown) tayyor qismni o'zi chizadi */
export function TypeText({ id, text, render, style }: { id: string; text: string; render?: (t: string) => ReactNode; style?: object }) {
  const { shown, done } = useTyped(id, text);
  return (
    <View accessibilityLabel={done ? undefined : text}>
      {render ? render(shown) : <Text style={style}>{shown}</Text>}
      {!done && <View style={{ width: 2, height: 16, backgroundColor: c.brand500, marginTop: 2 }} />}
    </View>
  );
}

/** Blok pastdan yumshoq chiqadi; `step` — ketma-ketlikdagi o'rni */
export function Rise({ step = 0, children }: { step?: number; children: ReactNode }) {
  const v = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 380, delay: step * 90, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v, step]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] });
  return <Animated.View style={{ opacity: v, transform: [{ translateY }] }}>{children}</Animated.View>;
}
