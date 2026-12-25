// Til kurslari lug'ati: ro'yxat matnini ajratish va lug'atdan test tuzish (sof funksiyalar).
import { uz } from '../messages/uz';
import { hasArabic, stripBidi } from './arabic';
import { addDays } from './discipline';
import { shuffle } from './foundation';

export type VocabInput = { word: string; translation: string; example?: string };
export type VocabQuestion = { text: string; options: string[]; correctIndex: number };

export const VOCAB_IMPORT_MAX = 300;
const OPTIONS = 4;

/**
 * Taqqoslash uchun: katta-kichik harf, ortiqcha bo'shliq, arabcha cho'zish chizig'i (ـ) va harakatlar yozilish tartibi farq qilmaydi.
 * Harakatlarning o'zi farq qiladi: عِلْم (ilm) va عَلَم (bayroq) — ikki xil so'z.
 */
export const vocabKey = (s: string) => stripBidi(s).normalize('NFC').replace(/\u0640/g, '').trim().toLowerCase().replace(/\s+/g, ' ');

// Qatorda birinchi topilgan ajratgich ishlatiladi: Excel'dan nusxa (tab), "so'z - tarjima", "so'z = tarjima", "so'z; tarjima"
const SEPARATORS = [/\t/, /\s+[-–—]\s+/, /\s*=\s*/, /\s*[;؛]\s*/];

/** Har qator — "so'z — tarjima — misol". Tushunilmagan qatorlar raqami `bad` da, takror so'zlar tashlanadi. */
export function parseVocab(text: string): { items: VocabInput[]; bad: number[] } {
  const items: VocabInput[] = [];
  const bad: number[] = [];
  const seen = new Set<string>();
  stripBidi(text).split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim().replace(/^[\d٠-٩]+[.)]\s+/, '');
    if (!line) return;
    const sep = SEPARATORS.find((s) => s.test(line));
    const [a = '', b = '', ...rest] = sep ? line.split(sep).map((x) => x.trim()) : [];
    // "kitob - كتاب": arabcha tomoni doim o'rganilayotgan so'z
    const [word, translation] = hasArabic(b) && !hasArabic(a) ? [b, a] : [a, b];
    if (!word || !translation) return void bad.push(i + 1);
    if (seen.has(vocabKey(word))) return;
    seen.add(vocabKey(word));
    const example = rest.filter(Boolean).join(' - ');
    items.push({ word, translation, ...(example && { example }) });
  });
  return { items, bad };
}

/**
 * Lug'atdan test: har so'zga ikki savol ("so'z → tarjima" va teskarisi), avval har so'zdan bittadan.
 * Chalg'ituvchilar `pool`dan; ma'nodosh so'z (tarjimasi bir xil) variantga tushmaydi. `existing` — bor savol matnlari, qaytarilmaydi.
 */
export function vocabQuestions(
  words: VocabInput[],
  pool: VocabInput[],
  max: number,
  existing: string[] = [],
  rand: () => number = Math.random,
): VocabQuestion[] {
  const used = new Set(existing.map(vocabKey));
  const make = (w: VocabInput, from: 'word' | 'translation'): VocabQuestion | null => {
    const to = from === 'word' ? 'translation' : 'word';
    const text = from === 'word' ? uz.lms.askTranslation(w.word) : uz.lms.askWord(w.translation);
    if (used.has(vocabKey(text))) return null;
    const options = [w[to].trim()];
    for (const p of shuffle(pool, rand)) {
      if (options.length === OPTIONS) break;
      if (vocabKey(p[from]) === vocabKey(w[from]) || options.some((o) => vocabKey(o) === vocabKey(p[to]))) continue;
      options.push(p[to].trim());
    }
    if (options.length < OPTIONS) return null;
    used.add(vocabKey(text));
    const mixed = shuffle(options, rand);
    return { text, options: mixed, correctIndex: mixed.indexOf(options[0]) };
  };
  const list = shuffle(words, rand);
  const round = (flip: number) => list.map((w, i) => make(w, (i + flip) % 2 ? 'translation' : 'word'));
  return [...round(0), ...round(1)].filter((q) => q !== null).slice(0, Math.max(0, max));
}

// ----- Kartochkalar bilan takrorlash (har to'g'ri javobdan keyin oraliq uzayadi) -----
/** box → keyingi takrorlashgacha kunlar: 1-marta bilsa ertaga, keyin 3, 7, 14, 30 kun */
const REVIEW_DAYS = [0, 1, 3, 7, 14, 30];
/** Shu bosqichdan "yodlangan": so'z kamida 3 xil kunda to'g'ri eslangan */
export const VOCAB_LEARNED_BOX = 3;

export type VocabReview = { box: number; dueAt: Date };

export const vocabDue = (p: { dueAt: Date } | null | undefined, now: Date) => !p || p.dueAt <= now;

/** Bilmasa — boshidan. Muddati kelmagan so'zni oldinroq takrorlash bosqichni oshirmaydi. Muddat — Tashkent kuni boshidan. */
export function reviewVocab(cur: VocabReview | null, known: boolean, now: Date): VocabReview {
  if (!known) return { box: 0, dueAt: now };
  if (cur && !vocabDue(cur, now)) return cur;
  const box = Math.min((cur?.box ?? 0) + 1, REVIEW_DAYS.length - 1);
  const today = new Date(now.getTime() + 5 * 3_600_000).toISOString().slice(0, 10);
  return { box, dueAt: new Date(`${addDays(today, REVIEW_DAYS[box])}T00:00:00+05:00`) };
}
