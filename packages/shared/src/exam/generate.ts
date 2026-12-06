// Kurs rejasidagi o'tilgan mavzular terminlaridan test savollari (AI'siz). AI kaliti ulangach konspektdan ham tuziladi.
import { fromText, type RichContent } from './content';
import { OPTION_COUNT } from './questions';

export type TopicTerms = { title: string; terms: { term: string; definition: string }[] };
export type GeneratedQuestion = { topic: string; content: RichContent; options: { content: RichContent; isCorrect: boolean }[] };

const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

function shuffle<T>(xs: T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** To'g'ri javob + boshqa terminlardan 3 ta chalg'ituvchi; yetmasa — null. */
function pick(correct: string, pool: string[], rand: () => number) {
  const seen = new Set([key(correct)]);
  const wrong: string[] = [];
  for (const p of shuffle(pool, rand)) {
    if (wrong.length === OPTION_COUNT - 1) break;
    if (!p.trim() || seen.has(key(p))) continue;
    seen.add(key(p));
    wrong.push(p);
  }
  if (wrong.length < OPTION_COUNT - 1) return null;
  return shuffle([{ text: correct, isCorrect: true }, ...wrong.map((text) => ({ text, isCorrect: false }))], rand).map((o) => ({
    content: fromText(o.text),
    isCorrect: o.isCorrect,
  }));
}

/**
 * Har bir termin uchun 2 xil savol: "atama → ta'rif" va "ta'rif → atama".
 * Chalg'ituvchilar `pool`dan (odatda butun kurs terminlari). Avval barcha "atama → ta'rif", keyin teskarisi — `max` kesganda ham ko'p termin qamraladi.
 */
export function termQuestions(topics: TopicTerms[], pool: TopicTerms['terms'], max: number, rand: () => number = Math.random): GeneratedQuestion[] {
  const defs = pool.map((t) => t.definition);
  const names = pool.map((t) => t.term);
  const done = new Set<string>();
  const items = topics.flatMap((tp) =>
    tp.terms
      .filter((t) => t.term.trim() && t.definition.trim() && !done.has(key(t.term)) && done.add(key(t.term)))
      .map((t) => ({ topic: tp.title, ...t })),
  );
  const forward = items.flatMap((t) => {
    const options = pick(t.definition, defs, rand);
    return options ? [{ topic: t.topic, content: fromText(`«${t.term}» — bu nima?`), options }] : [];
  });
  const backward = items.flatMap((t) => {
    const options = pick(t.term, names, rand);
    return options ? [{ topic: t.topic, content: fromText(`Qaysi atama ta'rifi: «${t.definition}»?`), options }] : [];
  });
  return [...forward, ...backward].slice(0, Math.max(0, max));
}
