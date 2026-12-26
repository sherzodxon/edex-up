'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { uz, type Role } from '@edex/shared';
import { useAuth } from '@/lib/auth';
import { Button, Card, cx, Logo } from './ui';

const t = uz.tour;
type Text = { title: string; text: string };
/** target — `data-tour` qiymati; side — mobil menyu ichida turadi (panel ochiladi) */
type Step = Text & { target: string; side?: boolean };
export type TourId = Role | 'GROUP';

const side = (texts: Record<string, Text>): Step[] => Object.entries(texts).map(([target, x]) => ({ ...x, target, side: true }));
const shell = (texts: Record<string, Text>): Step[] => [
  { ...t.menu, target: 'menu' },
  { ...t.notifications, target: 'notifications', side: true },
  ...side(texts),
  { ...t.logout, target: 'logout', side: true },
];
const STEPS: Record<TourId, Step[]> = {
  ADMIN: [{ ...t.menu, target: 'menu' }, { ...t.search, target: 'search', side: true }, ...shell(t.admin).slice(1)],
  TEACHER: shell(t.teacher),
  STUDENT: shell(t.student),
  GROUP: Object.entries(t.group).map(([k, x]) => ({ ...x, target: `tab-${k}` })),
};

const EVENT = 'edex-tour';
const keyOf = (id: TourId, userId: string) => `tour:${id}:${userId}`;
const find = (target: string) => document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
const desktop = () => matchMedia('(min-width: 768px)').matches;

const PAD = 6; // yoritilgan joy chetidagi bo'shliq
const GAP = 76; // strelka uchun joy
const EDGE = 16;
type Box = { x: number; y: number; w: number; h: number };
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));

/** Karta o'rni va strelka: avval o'ngda, keyin pastda, keyin tepada. Sig'masa — pastda, strelkasiz. */
function place(r: Box, card: { w: number; h: number }, vw: number, vh: number) {
  const cx0 = r.x + r.w / 2;
  const cy0 = r.y + r.h / 2;
  if (vw - (r.x + r.w) >= card.w + GAP + EDGE) {
    const left = r.x + r.w + GAP;
    const top = clamp(cy0 - card.h / 2 + 40, EDGE, vh - card.h - EDGE);
    const y = clamp(cy0 + 40, top + 28, top + card.h - 28);
    return { left, top, d: `M ${left - 6} ${y} Q ${left - GAP / 2} ${y} ${r.x + r.w + 8} ${cy0}` };
  }
  const left = clamp(cx0 - card.w / 2, EDGE, vw - card.w - EDGE);
  // strelka biroz yon tomondan chiqib egiladi
  const x = clamp(cx0 + (cx0 > vw / 2 ? -56 : 56), left + 32, left + card.w - 32);
  if (vh - (r.y + r.h) >= card.h + GAP + EDGE) {
    const top = r.y + r.h + GAP;
    return { left, top, d: `M ${x} ${top - 6} Q ${x} ${top - GAP / 2} ${cx0} ${r.y + r.h + 8}` };
  }
  if (r.y >= card.h + GAP + EDGE) {
    const top = r.y - GAP - card.h;
    return { left, top, d: `M ${x} ${top + card.h + 6} Q ${x} ${top + card.h + GAP / 2} ${cx0} ${r.y - 8}` };
  }
  return { left, top: vh - card.h - EDGE, d: '' };
}

/** Birinchi kirishda tugmalarni strelka bilan ko'rsatadi. Ko'rilgani shu qurilmada eslab qolinadi. */
export function Tour({ id, onMenu }: { id: TourId; onMenu?: (open: boolean) => void }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const [steps, setSteps] = useState<Step[] | null>(null);
  // -1 — salomlashish kartasi
  const [i, setI] = useState(-1);
  const [box, setBox] = useState<Box | null>(null);
  const [size, setSize] = useState({ w: 320, h: 190 });
  const card = useRef<HTMLDivElement>(null);
  const userId = user?.id;
  const step = steps && i >= 0 ? steps[i] : null;

  const open = useCallback(() => {
    // mobil menyu tugmasi desktopda yo'q; ruxsat berilmagan bo'limlar ham tashlab ketiladi
    const list = STEPS[id].filter((s) => (s.target === 'menu' ? !desktop() : find(s.target)));
    if (!list.length) return;
    setSteps(list);
    setI(id === 'GROUP' ? 0 : -1);
  }, [id]);
  const close = useCallback(() => {
    if (userId) localStorage.setItem(keyOf(id, userId), '1');
    setSteps(null);
    setBox(null);
    onMenu?.(false);
  }, [id, userId, onMenu]);

  useEffect(() => {
    if (!userId) return;
    const onReplay = (e: Event) => (e as CustomEvent<TourId>).detail === id && open();
    window.addEventListener(EVENT, onReplay);
    // sahifa chizilib bo'lgach; boshqa oyna yoki tanishuv ochiq bo'lsa — keyingi safar
    const timer = setTimeout(() => {
      if (!localStorage.getItem(keyOf(id, userId)) && !document.querySelector('[role=dialog]')) open();
    }, 900);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(EVENT, onReplay);
    };
  }, [id, userId, open, pathname]);

  // qadam almashsa: kerak bo'lsa mobil menyu ochiladi, element ko'rinadigan joyga keltiriladi
  useEffect(() => {
    if (!step) return setBox(null);
    const mobile = !desktop();
    if (mobile) onMenu?.(!!step.side);
    const measure = () => {
      const el = find(step.target);
      if (!el) return setBox(null);
      const r = el.getBoundingClientRect();
      setBox({ x: r.x - PAD, y: r.y - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 });
    };
    const go = () => {
      find(step.target)?.scrollIntoView({ block: 'center', inline: 'center' });
      measure();
    };
    go();
    // mobil panel siljib chiqib bo'lgach yana o'lchanadi
    const timer = setTimeout(go, 340);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [step, onMenu]);

  useLayoutEffect(() => {
    const el = card.current;
    if (el && (el.offsetWidth !== size.w || el.offsetHeight !== size.h)) setSize({ w: el.offsetWidth, h: el.offsetHeight });
  });

  const last = !!steps && i === steps.length - 1;
  const next = useCallback(() => (last ? close() : setI((x) => x + 1)), [last, close]);
  useEffect(() => {
    if (!steps) return;
    card.current?.querySelector<HTMLElement>('[data-next]')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      } else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') setI((x) => Math.max(id === 'GROUP' ? 0 : -1, x - 1));
      else if (e.key === 'Tab') {
        // fokus karta ichida aylanadi
        const f = [...(card.current?.querySelectorAll<HTMLElement>('button') ?? [])];
        const at = f.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        f[(at + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [steps, i, id, next, close]);

  if (!steps || !user) return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pos = step && box ? place(box, size, vw, vh) : { left: (vw - size.w) / 2, top: (vh - size.h) / 2, d: '' };

  return createPortal(
    <div className="fixed inset-0 z-[90] print:hidden">
      {/* yoritilgan joy: atrofi soya bilan qorayadi va keyingi tugmaga silliq siljiydi */}
      <div
        aria-hidden
        className={cx('absolute rounded-2xl transition-all duration-500 ease-calm motion-reduce:transition-none', step && box && 'ring-2 ring-white/90')}
        style={{
          boxShadow: '0 0 0 200vmax rgb(15 26 10 / 0.58)',
          ...(step && box ? { left: box.x, top: box.y, width: box.w, height: box.h } : { left: vw / 2, top: vh / 2, width: 0, height: 0 }),
        }}
      />
      {pos.d && (
        <svg aria-hidden className="absolute inset-0 size-full">
          <defs>
            <marker id="tour-head" viewBox="0 0 12 12" refX="9" refY="6" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M 2 1.5 L 9.5 6 L 2 10.5" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </marker>
          </defs>
          <path key={pos.d} d={pos.d} pathLength={1} fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" markerEnd="url(#tour-head)" className="tour-arrow" />
        </svg>
      )}
      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-text"
        className="absolute w-80 max-w-[calc(100vw-2rem)] rounded-[1.75rem] bg-white/95 p-5 shadow-2xl ring-1 ring-white/60 backdrop-blur-xl backdrop-saturate-150 transition-all duration-500 ease-calm motion-reduce:transition-none"
        style={{ left: pos.left, top: pos.top }}
      >
        <div key={i} className="tour-text" aria-live="polite">
          {!step && <Logo className="mb-4 size-14" />}
          <h2 id="tour-title" className="text-xl tracking-tight">
            {step?.title ?? t.hello(user.firstName)}
          </h2>
          <p id="tour-text" className="mt-1 text-[15px] leading-relaxed text-ink-soft">
            {step?.text ?? t.helloText}
          </p>
        </div>
        {step && (
          <div aria-hidden className="mt-4 flex gap-1.5">
            {steps.map((s, k) => (
              <span key={s.target} className={cx('h-1.5 rounded-full transition-all duration-300', k === i ? 'w-5 bg-brand-600' : 'w-1.5 bg-ink/15')} />
            ))}
          </div>
        )}
        <div className="mt-4 flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={last ? () => setI(i - 1) : close}>
            {last && i > 0 ? t.back : t.skip}
          </Button>
          <Button size="sm" data-next onClick={next}>
            {!step ? t.start : last ? t.done : t.next}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Sozlamalarda: tanishuvni qayta boshlash (ustozda guruh sahifasidagisi ham keyingi ochilganda chiqadi). */
export function TourCard({ id }: { id: Role }) {
  const { user } = useAuth();
  return (
    <Card>
      <h2 className="font-semibold">{t.title}</h2>
      <p className="mb-3 text-sm text-ink-muted">{t.hint}</p>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => {
          if (user) localStorage.removeItem(keyOf('GROUP', user.id));
          window.dispatchEvent(new CustomEvent(EVENT, { detail: id }));
        }}
      >
        {t.replay}
      </Button>
    </Card>
  );
}
