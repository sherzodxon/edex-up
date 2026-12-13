/**
 * Tasdiqlash oynasi va tepadan chiqadigan xabarlar (tizim Alert'i o'rniga) — Mentor va EdEx Up'da bir xil nusxa.
 * Funksiyalar hook emas: istalgan joydan chaqiriladi; ko'rsatish `FeedbackHost` (root layout).
 */
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Animated, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { uz } from '@edex/shared';
import { c } from './theme';

type Tone = 'success' | 'error' | 'info';
type Toast = { id: number; tone: Tone; title?: string; text: string };
type Confirm = { title: string; message?: string; yes: string; danger: boolean; onYes: () => void };

let state: { toasts: Toast[]; confirm: Confirm | null } = { toasts: [], confirm: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<typeof state>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
let seq = 0;
const dismiss = (id: number) => set({ toasts: state.toasts.filter((x) => x.id !== id) });

function push(tone: Tone, text: string, title?: string) {
  const id = ++seq;
  set({ toasts: [...state.toasts.slice(-2), { id, tone, text, title }] });
  setTimeout(() => dismiss(id), tone === 'error' ? 6000 : 3500);
}

export const toast = {
  success: (text: string, title: string = uz.common.success) => push('success', text, title),
  error: (e: unknown) => push('error', e instanceof Error ? e.message : typeof e === 'string' ? e : uz.errors.unknown, uz.common.error),
  info: (text: string, title?: string) => push('info', text, title),
};

/** Tasdiq so'rash (o'chirish kabi): `danger` — qizil tugma. */
export function ask(title: string, message: string, yes: string, onYes: () => void, danger = false) {
  set({ confirm: { title, message, yes, danger, onYes } });
}

/** Oddiy xabar (eski `notice` o'rniga) — tepada chiqadi. */
export const notice = (title: string, message?: string) => push('info', message ?? title, message ? title : undefined);

const TONE: Record<Tone, { icon: React.ComponentProps<typeof Ionicons>['name']; fg: string; bg: string }> = {
  success: { icon: 'checkmark-circle', fg: c.brand600, bg: c.brand50 },
  error: { icon: 'alert-circle', fg: c.alert600, bg: c.alert50 },
  info: { icon: 'information-circle', fg: c.ink, bg: c.sand100 },
};

function ToastView({ t }: { t: Toast }) {
  const y = useRef(new Animated.Value(-24)).current;
  const o = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.spring(y, { toValue: 0, useNativeDriver: true, speed: 18, bounciness: 6 }),
      Animated.timing(o, { toValue: 1, duration: 160, useNativeDriver: true }),
    ]).start();
  }, [y, o]);
  const k = TONE[t.tone];
  return (
    <Animated.View style={{ transform: [{ translateY: y }], opacity: o }}>
      <Pressable
        onPress={() => dismiss(t.id)}
        accessibilityRole="alert"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          backgroundColor: c.white,
          borderRadius: 18,
          padding: 12,
          borderWidth: 1,
          borderColor: t.tone === 'error' ? '#f3c4bc' : c.sand200,
          shadowColor: '#000',
          shadowOpacity: 0.12,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 6 },
          elevation: 8,
        }}
      >
        <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: k.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={k.icon} size={22} color={k.fg} />
        </View>
        <View style={{ flex: 1 }}>
          {!!t.title && <Text style={{ fontFamily: 'Faustina_700Bold', color: c.ink, fontSize: 14 }}>{t.title}</Text>}
          <Text style={{ fontFamily: 'Faustina_400Regular', color: c.inkMuted, fontSize: 13 }}>{t.text}</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export function FeedbackHost() {
  const s = useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => state,
  );
  const insets = useSafeAreaInsets();
  const cf = s.confirm;
  const close = () => set({ confirm: null });
  return (
    <>
      <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 8, left: 12, right: 12, gap: 8, zIndex: 100 }}>
        {s.toasts.map((t) => (
          <ToastView key={t.id} t={t} />
        ))}
      </View>
      {cf && (
        <Modal transparent animationType="fade" onRequestClose={close}>
          <Pressable style={{ flex: 1, backgroundColor: '#00000066', justifyContent: 'flex-end' }} onPress={close}>
            <Pressable style={{ backgroundColor: c.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 22, paddingBottom: insets.bottom + 22, gap: 14 }}>
              <View style={{ flexDirection: 'row', gap: 14 }}>
                <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: cf.danger ? c.alert50 : c.brand50, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={cf.danger ? 'warning-outline' : 'help-circle-outline'} size={26} color={cf.danger ? c.alert600 : c.brand600} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ fontFamily: 'Marcellus_400Regular', fontSize: 21, color: c.ink }}>{cf.title}</Text>
                  {!!cf.message && <Text style={{ fontFamily: 'Faustina_400Regular', fontSize: 14, color: c.inkMuted }}>{cf.message}</Text>}
                  {cf.danger && <Text style={{ fontFamily: 'Faustina_400Regular', fontSize: 12, color: c.sand400 }}>{uz.common.irreversible}</Text>}
                </View>
              </View>
              <Pressable
                onPress={() => {
                  close();
                  cf.onYes();
                }}
                style={({ pressed }) => ({ minHeight: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: cf.danger ? c.alert600 : c.brand600, opacity: pressed ? 0.8 : 1 })}
              >
                <Text style={{ color: c.white, fontFamily: 'Faustina_700Bold', fontSize: 16 }}>{cf.yes}</Text>
              </Pressable>
              <Pressable onPress={close} style={{ minHeight: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.sand200 }}>
                <Text style={{ color: c.ink, fontFamily: 'Faustina_600SemiBold', fontSize: 15 }}>{uz.common.cancel}</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </>
  );
}
