import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { bidi, SPEECH_LOCALE, uz, type CourseLanguage, type VocabItem } from '@edex/shared';
import { api } from './api';
import { arabicStyle } from './arabic';
import { toast } from './feedback';
import { c } from './theme';
import { Btn, Card, Empty, s } from './ui';

const t = uz.lms;

/** Telefonning o'z ovozi (TTS). Til ovozi o'rnatilmagan bo'lsa — xabar. */
async function speak(text: string, language: CourseLanguage) {
  const voices = await Speech.getAvailableVoicesAsync().catch(() => []);
  if (voices.length && !voices.some((v) => v.language.toLowerCase().startsWith(language))) return toast.info(t.noVoice(uz.courseLanguage[language]));
  await Speech.stop();
  Speech.speak(text, { language: SPEECH_LOCALE[language], rate: 0.9 });
}

export function SpeakButton({ text, language }: { text: string; language: CourseLanguage | null }) {
  if (!language) return null;
  return (
    <Pressable
      onPress={() => void speak(text, language)}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`${t.listen}: ${text}`}
      style={({ pressed }) => [{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brand50 }, pressed && { opacity: 0.6 }]}
    >
      <Ionicons name="volume-high-outline" size={20} color={c.brand700} />
    </Pressable>
  );
}

const shuffled = <T,>(xs: T[]) => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

/** Kartochkalar: bugun takrorlanadigan so'zlar; bilmagani navbat oxiriga qaytadi. */
export function VocabPractice({ groupId, words, language, onClose }: { groupId: string; words: VocabItem[]; language: CourseLanguage | null; onClose: () => void }) {
  const [queue, setQueue] = useState(() => shuffled(words.filter((w) => w.due)));
  const [open, setOpen] = useState(false);
  // javoblar ketma-ket yuboriladi: bir so'zning «bilmayman» va «bilaman»i o'rin almashmasin
  const sending = useRef<Promise<unknown>>(Promise.resolve());
  const card = queue[0];

  function answer(known: boolean) {
    sending.current = sending.current.then(() => api.post(`/groups/${groupId}/vocab/${card.id}/review`, { known })).catch((e) => toast.error(e));
    setQueue(known ? queue.slice(1) : [...queue.slice(1), card]);
    setOpen(false);
  }
  const close = () => void sending.current.then(onClose);

  return (
    <Card style={{ gap: 14 }}>
      <View style={s.rowBetween}>
        <Text style={s.h2}>{t.practiceTitle}</Text>
        <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={uz.common.close}>
          <Ionicons name="close" size={24} color={c.inkMuted} />
        </Pressable>
      </View>
      {card ? (
        <>
          <Text style={s.muted}>{t.practiceLeft(queue.length)}</Text>
          <View style={{ minHeight: 200, borderRadius: 20, backgroundColor: c.sand50, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 20 }}>
            <Text style={[{ fontSize: 30, color: c.ink, fontFamily: 'Onest_700Bold' }, arabicStyle(card.word, 32, true), { textAlign: 'center' }]}>{bidi(card.word)}</Text>
            <SpeakButton text={card.word} language={language} />
            {open && (
              <>
                <Text style={{ fontSize: 20, textAlign: 'center', color: c.brand700, fontFamily: 'Onest_600SemiBold' }}>{card.translation}</Text>
                {card.example && <Text style={[s.muted, arabicStyle(card.example, 16), { textAlign: 'center' }]}>{bidi(card.example)}</Text>}
              </>
            )}
          </View>
          {open ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Btn label={t.dontKnow} variant="secondary" icon="close" onPress={() => answer(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <Btn label={t.know} icon="checkmark" onPress={() => answer(true)} />
              </View>
            </View>
          ) : (
            <Btn label={t.showAnswer} onPress={() => setOpen(true)} />
          )}
        </>
      ) : (
        <>
          <Empty icon="checkmark-done-outline" text={t.practiceDone} hint={t.practiceDoneHint} />
          <Btn label={t.practiceAll} variant="secondary" icon="refresh" onPress={() => setQueue(shuffled(words))} />
        </>
      )}
    </Card>
  );
}
