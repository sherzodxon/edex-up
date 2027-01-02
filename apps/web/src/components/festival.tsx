'use client';

import { useQuery } from '@tanstack/react-query';
import { BookOpen, Flower2, GraduationCap, MoonStar, Snowflake, Star, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FESTIVALS, uz, type FestivalIcon, type FestivalId, type FestivalMessage, type FestivalToday } from '@edex/shared';
import { api } from '@/lib/api';
import { cx, Logo } from './ui';

/** Bayram bezagi (utils/festival.ts): bosh sahifada tabrik kartasi va bir marta uchib o'tadigan bezak, menyuda logo yonida belgi. */
const ICONS: Record<FestivalIcon, LucideIcon> = { snow: Snowflake, flower: Flower2, star: Star, moon: MoonStar, book: BookOpen, school: GraduationCap };

function useFestival() {
  const { data } = useQuery({ queryKey: ['/me/festival'], queryFn: () => api.get<FestivalToday>('/me/festival'), staleTime: 60 * 60_000 });
  return data?.id && FESTIVALS[data.id] ? { id: data.id, message: data.message ?? uz.festival[data.id], ...FESTIVALS[data.id] } : null;
}

export function FestiveLogo({ className }: { className?: string }) {
  const f = useFestival();
  if (!f) return <Logo className={className} />;
  const Icon = ICONS[f.icon];
  return (
    <span className="relative shrink-0">
      <Logo className={className} />
      <span title={f.message.title} style={{ background: f.card }} className="absolute -top-1.5 -right-1.5 grid size-4.5 place-items-center rounded-full text-white ring-2 ring-white">
        <Icon className="size-3" aria-hidden />
      </span>
    </span>
  );
}

// sayt ochilganda bir marta: bosh sahifaga har qaytganda takrorlanmaydi
let played = false;
const PIECES = 28;
/** Eng oxirgi bo'lak ham tushib bo'ladigan vaqt: kechikish (≤7 s) + tushish (≤12 s) */
const FALL_MS = 19_000;

function Falling({ icon, colors }: { icon: FestivalIcon; colors: string[] }) {
  const [on, setOn] = useState(!played);
  const [pieces] = useState(() =>
    Array.from({ length: PIECES }, (_, i) => ({
      left: `${Math.random() * 100}%`,
      size: 12 + Math.random() * 14,
      color: colors[i % colors.length],
      animationDelay: `${Math.random() * 7}s`,
      animationDuration: `${8 + Math.random() * 4}s`,
      drift: `${Math.random() * 120 - 60}px`,
    })),
  );
  useEffect(() => {
    played = true;
    const id = setTimeout(() => setOn(false), FALL_MS);
    return () => clearTimeout(id);
  }, []);
  if (!on) return null;
  const Icon = ICONS[icon];
  return (
    <div aria-hidden className="festive-fall pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {pieces.map(({ size, color, drift, ...style }, i) => (
        <span key={i} style={{ ...style, color, ['--drift' as string]: drift }}>
          <Icon style={{ width: size, height: size }} fill={icon === 'star' ? 'currentColor' : 'none'} />
        </span>
      ))}
    </div>
  );
}

export function FestiveCard() {
  const f = useFestival();
  if (!f) return null;
  return (
    <>
      {f.fall.length > 0 && <Falling icon={f.falling} colors={f.fall} />}
      <div className="mb-5">
        <FestiveBanner id={f.id} message={f.message} />
      </div>
    </>
  );
}

/** Kartaning o'zi: bosh sahifada va sozlamadagi ko'rib chiqishda */
export function FestiveBanner({ id, message: { title, text } }: { id: FestivalId; message: FestivalMessage }) {
  const f = FESTIVALS[id];
  const Icon = ICONS[f.icon];
  const calm = f.fall.length === 0;
  return (
    <section style={{ background: f.card }} className="relative overflow-hidden rounded-card px-5 pt-6 pb-5 text-white">
      {!calm && (
        <div aria-hidden className="absolute inset-x-0 top-0 flex justify-between border-t-2 border-white/25 px-4">
          {Array.from({ length: 16 }, (_, i) => (
            <span key={i} style={{ background: f.fall[i % f.fall.length], animationDelay: `${(i % 4) * 0.4}s` }} className={cx('festive-bulb h-2.5 w-2 rounded-b-full', i % 2 === 1 && 'max-sm:hidden')} />
          ))}
        </div>
      )}
      <Icon aria-hidden strokeWidth={1.25} className="absolute -right-5 -bottom-8 size-32 opacity-15" />
      <h2 className="relative pr-16 text-lg leading-snug font-semibold">{title}</h2>
      <p className="relative mt-1 pr-16 text-sm text-white/85">{text}</p>
    </section>
  );
}
