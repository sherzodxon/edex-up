/**
 * Yuklanish ko'rinishlari (ikkala ilovada bir xil nusxa): ingichka chiziq, tugmadagi nuqtalar va kontent shaklidagi placeholder.
 * «Harakatni kamaytirish» yoqilgan bo'lsa — harakatsiz.
 */
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import { uz } from '@edex/shared';
import { c } from './theme';

let reduceMotion = false;
void AccessibilityInfo.isReduceMotionEnabled().then((v) => (reduceMotion = v));

/** 0 → 1 cheksiz takror; `delay` — bosqichma-bosqich boshlanishi uchun */
function useLoop(duration: number, delay = 0, yoyo = false) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const step = (toValue: number, ms: number) => Animated.timing(v, { toValue, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence(yoyo ? [step(1, duration), step(0, duration)] : [step(1, duration), Animated.delay(150)]));
    const id = setTimeout(() => !reduceMotion && loop.start(), delay);
    return () => {
      clearTimeout(id);
      loop.stop();
    };
  }, [v, duration, delay, yoyo]);
  return v;
}

/** Asosiy loader; `full` — ekran markazida (ilova ochilayotganda) */
export function Loading({ full }: { full?: boolean }) {
  const translateX = useLoop(1000).interpolate({ inputRange: [0, 1], outputRange: [-30, 72] });
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={uz.common.loading}
      style={[{ alignItems: 'center', justifyContent: 'center', paddingVertical: 32 }, full && { flex: 1, backgroundColor: c.sand50 }]}
    >
      <View style={{ width: 72, height: 3, borderRadius: 2, overflow: 'hidden', backgroundColor: c.sand200 }}>
        <Animated.View style={{ width: 30, height: 3, borderRadius: 2, backgroundColor: c.brand500, transform: [{ translateX }] }} />
      </View>
    </View>
  );
}

function Dot({ delay, color }: { delay: number; color: string }) {
  const v = useLoop(320, delay, true);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [2, -3] });
  return <Animated.View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: color, transform: [{ translateY }] }} />;
}

/** Tugma ichidagi kichik loader */
export const Dots = ({ color, style }: { color: string; style?: StyleProp<ViewStyle> }) => (
  <View accessibilityRole="progressbar" accessibilityLabel={uz.common.loading} style={[{ flexDirection: 'row', gap: 4 }, style]}>
    <Dot delay={0} color={color} />
    <Dot delay={120} color={color} />
    <Dot delay={240} color={color} />
  </View>
);

const Bar = ({ w, h = 12, style }: { w: DimensionValue; h?: number; style?: StyleProp<ViewStyle> }) => (
  <View style={[{ width: w, height: h, borderRadius: h > 30 ? 14 : 6, backgroundColor: c.sand200 }, style]} />
);
const box: ViewStyle = { backgroundColor: c.white, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: c.sand200, gap: 12 };
const WIDTHS: DimensionValue[] = ['60%', '45%', '70%', '50%', '65%'];

/** Kelayotgan kontent shaklidagi placeholder. `list` — odam/guruh kartalari, `detail` — bitta narsa, `chat` — xabarlar, `text` — konspekt */
export function Skeleton({ kind = 'list' }: { kind?: 'list' | 'detail' | 'chat' | 'text' }) {
  const pulse = useLoop(750, 0, true);
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] });
  return (
    <Animated.View accessibilityRole="progressbar" accessibilityLabel={uz.common.loading} style={{ opacity, gap: 10 }}>
      {kind === 'list' &&
        WIDTHS.map((w, i) => (
          <View key={i} style={[box, { flexDirection: 'row', alignItems: 'center' }]}>
            <Bar w={42} h={42} style={{ borderRadius: 21 }} />
            <View style={{ flex: 1, gap: 8 }}>
              <Bar w={w} h={14} />
              <Bar w="35%" h={10} />
            </View>
          </View>
        ))}
      {kind === 'detail' && (
        <>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {[0, 1].map((i) => (
              <View key={i} style={[box, { flex: 1 }]}>
                <Bar w={36} h={36} />
                <Bar w="60%" h={18} />
                <Bar w="80%" h={10} />
              </View>
            ))}
          </View>
          <View style={box}>
            {WIDTHS.map((w, i) => (
              <Bar key={i} w={w} />
            ))}
          </View>
        </>
      )}
      {kind === 'chat' &&
        WIDTHS.map((w, i) => <Bar key={i} w={w} h={44} style={{ borderRadius: 18, marginHorizontal: 16, alignSelf: i % 2 ? 'flex-end' : 'flex-start' }} />)}
      {kind === 'text' && (['40%', '100%', '92%', '80%', '100%', '60%'] as DimensionValue[]).map((w, i) => <Bar key={i} w={w} />)}
    </Animated.View>
  );
}
