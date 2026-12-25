'use client';

import { Check, PartyPopper, RotateCcw, Volume2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SPEECH_LOCALE, uz, type CourseLanguage, type VocabItem } from '@edex/shared';
import { api } from '@/lib/api';
import { textAttrs } from '@/lib/bidi';
import { toast } from '../feedback';
import { Button, EmptyState, Modal } from '../ui';

const t = uz.lms;

/** Brauzerning o'z ovozi (Web Speech). Til ovozi o'rnatilmagan bo'lsa — xabar. */
function speak(text: string, language: CourseLanguage) {
  const synth = window.speechSynthesis;
  const voices = synth?.getVoices() ?? [];
  // ro'yxat hali yuklanmagan (bo'sh) bo'lishi mumkin; ovozni tilga qarab brauzerning o'zi tanlaydi
  if (!synth || (voices.length && !voices.some((v) => v.lang.toLowerCase().startsWith(language)))) return toast.info(t.noVoice(uz.courseLanguage[language]));
  const u = new SpeechSynthesisUtterance(text);
  u.lang = SPEECH_LOCALE[language];
  u.rate = 0.9;
  synth.cancel();
  synth.speak(u);
}

export function SpeakButton({ text, language }: { text: string; language: CourseLanguage | null }) {
  // Chrome ovozlar ro'yxatini birinchi so'rovdan keyin yuklaydi
  useEffect(() => void window.speechSynthesis?.getVoices(), []);
  if (!language) return null;
  return (
    <button
      type="button"
      onClick={() => speak(text, language)}
      aria-label={`${t.listen}: ${text}`}
      title={t.listen}
      className="grid size-9 shrink-0 place-items-center rounded-full text-brand-700 transition-colors hover:bg-brand-50"
    >
      <Volume2 className="size-4.5" aria-hidden />
    </button>
  );
}

const shuffled = <T,>(xs: T[]) => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

/** Kartochkalar: bugun takrorlanadigan so'zlar; bilmagani navbat oxiriga qaytadi. */
export function VocabPractice({
  groupId,
  words,
  language,
  onClose,
}: {
  groupId: string;
  words: VocabItem[];
  language: CourseLanguage | null;
  onClose: () => void;
}) {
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
    <Modal title={t.practiceTitle} onClose={close}>
      {card ? (
        <div className="space-y-4">
          <p className="text-sm text-ink-muted" aria-live="polite">
            {t.practiceLeft(queue.length)}
          </p>
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-2xl bg-sand-50 p-6 text-center ring-1 ring-sand-200">
            <div className="flex items-center gap-2">
              <p className="text-3xl font-semibold break-words" lang={language ?? undefined} {...textAttrs(card.word)}>
                {card.word}
              </p>
              <SpeakButton text={card.word} language={language} />
            </div>
            {open && (
              <div aria-live="polite">
                <p className="text-xl text-brand-700">{card.translation}</p>
                {card.example && (
                  <p className="mt-2 text-sm text-ink-muted italic" lang={language ?? undefined} {...textAttrs(card.example)}>
                    {card.example}
                  </p>
                )}
              </div>
            )}
          </div>
          {open ? (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" keepLabel onClick={() => answer(false)}>
                <X className="size-4" aria-hidden />
                {t.dontKnow}
              </Button>
              <Button keepLabel onClick={() => answer(true)}>
                <Check className="size-4" aria-hidden />
                {t.know}
              </Button>
            </div>
          ) : (
            <Button className="w-full" onClick={() => setOpen(true)}>
              {t.showAnswer}
            </Button>
          )}
        </div>
      ) : (
        <EmptyState
          bare
          icon={PartyPopper}
          text={t.practiceDone}
          hint={t.practiceDoneHint}
          action={
            <Button variant="secondary" keepLabel onClick={() => setQueue(shuffled(words))}>
              <RotateCcw className="size-4" aria-hidden />
              {t.practiceAll}
            </Button>
          }
        />
      )}
    </Modal>
  );
}
