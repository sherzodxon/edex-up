'use client';

/**
 * AI xabarlari uchun harakat: yulduzcha loader, matnning chapdan o'ngga yozilishi va bloklarning ketma-ket chiqishi.
 * Bir xabar sessiyada bir marta yoziladi (keyingi ochilishda darhol to'liq) — har yangilanishda qayta yozilib turmaydi.
 * prefers-reduced-motion yoqilgan bo'lsa animatsiya yo'q.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { cx } from './ui';

const STAR = 'M12 0C13.3 8.8 15.2 10.7 24 12 15.2 13.3 13.3 15.2 12 24 10.7 15.2 8.8 13.3 0 12 8.8 10.7 10.7 8.8 12 0Z';

function Star({ size, delay, className }: { size: number; delay: number; className: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={cx('ai-star', className)} style={{ animationDelay: `${delay}ms` }} aria-hidden>
      <path d={STAR} fill="currentColor" />
    </svg>
  );
}

/** «AI o'ylayapti»: uchta miltillovchi yulduzcha va yaltiroq yozuv */
export function AiLoader({ label, className }: { label: string; className?: string }) {
  return (
    <span role="status" className={cx('inline-flex items-center gap-2 text-sm', className)}>
      <span className="relative inline-block size-6">
        <Star size={16} delay={0} className="absolute top-1 left-1 text-brand-500" />
        <Star size={9} delay={350} className="absolute top-0 right-0 text-amber-400" />
        <Star size={7} delay={700} className="absolute bottom-0 left-0 text-brand-400" />
      </span>
      <span className="ai-shimmer font-medium">{label}</span>
    </span>
  );
}

const SEEN_KEY = 'edex-ai-seen';
const seenList = (): string[] => {
  try {
    return JSON.parse(sessionStorage.getItem(SEEN_KEY) ?? '[]');
  } catch {
    return []; // sessionStorage yo'q (maxfiy rejim) — har safar yoziladi
  }
};
const markSeen = (id: string) => {
  try {
    sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seenList().slice(-200), id]));
  } catch {
    // e'tiborsiz
  }
};
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Matnni chapdan o'ngga yozadi. `id` — xabar kaliti (sessiyada bir marta). `render` — tayyor qismni chizish (masalan Markdown).
 * Davomiyligi matn uzunligiga qarab, lekin ≤ `maxMs`.
 */
export function useTyped(id: string, text: string, maxMs = 2200) {
  const [n, setN] = useState(text.length);
  useEffect(() => {
    if (reduced() || seenList().includes(id)) return setN(text.length);
    const total = text.length;
    const ms = Math.min(maxMs, Math.max(500, total * 18));
    const t0 = performance.now();
    let raf = 0;
    setN(0);
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      setN(Math.round(total * k));
      if (k < 1) raf = requestAnimationFrame(tick);
      // tugagach belgilanadi: StrictMode effektni ikki marta ishga tushirsa ham yozish to'xtab qolmaydi
      else markSeen(id);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [id, text, maxMs]);
  return { shown: text.slice(0, n), done: n >= text.length };
}

export function TypeText({ id, text, render, className }: { id: string; text: string; render?: (t: string) => ReactNode; className?: string }) {
  const { shown, done } = useTyped(id, text);
  return (
    <div className={className} aria-label={done ? undefined : text}>
      {render ? render(shown) : <span className="whitespace-pre-wrap">{shown}</span>}
      {!done && <span className="ai-caret" aria-hidden />}
    </div>
  );
}

/** Blok pastdan yumshoq chiqadi; `step` — ketma-ketlikdagi o'rni */
export function Rise({ step = 0, children, className, as: Tag = 'div' }: { step?: number; children: ReactNode; className?: string; as?: 'div' | 'li' | 'p' }) {
  const style: CSSProperties = { animationDelay: `${step * 90}ms` };
  return (
    <Tag className={cx('ai-rise', className)} style={style}>
      {children}
    </Tag>
  );
}
