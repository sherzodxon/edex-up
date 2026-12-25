'use client';

import { ArrowRight } from 'lucide-react';
import { dayOf, formatDateOnly, todayTashkent, uz, type SlotRow } from '@edex/shared';
import { cx } from './ui';

export type GridItem = {
  id: string;
  weekday: number;
  startTime: string;
  endTime: string;
  title: string;
  subtitle?: string;
  colorKey: string;
};

const DAY_START = 7 * 60;
const DAY_END = 22 * 60;
const PX_PER_MIN = 1;
const COLORS = [
  'bg-brand-100 text-brand-900 ring-brand-300',
  'bg-emerald-100 text-emerald-900 ring-emerald-300',
  'bg-amber-100 text-amber-900 ring-amber-300',
  'bg-sky-100 text-sky-900 ring-sky-300',
  'bg-rose-100 text-rose-900 ring-rose-300',
  'bg-violet-100 text-violet-900 ring-violet-300',
  'bg-teal-100 text-teal-900 ring-teal-300',
];

const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
const colorFor = (key: string) => COLORS[[...key].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];

/** Bir kunda kesishgan darslar yonma-yon "yo'lak"larga joylanadi. */
function layoutDay(items: GridItem[]) {
  const sorted = [...items].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const laneEnds: string[] = [];
  const placed = sorted.map((item) => {
    let lane = laneEnds.findIndex((end) => end <= item.startTime);
    if (lane === -1) lane = laneEnds.push(item.endTime) - 1;
    else laneEnds[lane] = item.endTime;
    return { item, lane };
  });
  return { placed, lanes: Math.max(1, laneEnds.length) };
}

/** Haftalik ko'rinish: kunlar × vaqt. */
export function WeekGrid({ items, onItemClick }: { items: GridItem[]; onItemClick?: (item: GridItem) => void }) {
  const height = (DAY_END - DAY_START) * PX_PER_MIN;
  const hours = Array.from({ length: (DAY_END - DAY_START) / 60 + 1 }, (_, i) => DAY_START / 60 + i);

  return (
    <div className="overflow-x-auto rounded-(--radius-card) bg-white ring-1 ring-sand-200">
      <div className="grid min-w-[760px]" style={{ gridTemplateColumns: '48px repeat(7, minmax(0, 1fr))' }}>
        <div />
        {[1, 2, 3, 4, 5, 6, 7].map((d) => (
          <div key={d} className="border-b border-l border-sand-200 py-2 text-center text-xs font-semibold text-ink-muted">
            {uz.weekdays[d]}
          </div>
        ))}

        <div className="relative" style={{ height }}>
          {hours.map((h) => (
            <span
              key={h}
              className="absolute right-1 -translate-y-1/2 text-[10px] text-sand-400"
              style={{ top: (h * 60 - DAY_START) * PX_PER_MIN }}
            >
              {String(h).padStart(2, '0')}:00
            </span>
          ))}
        </div>

        {[1, 2, 3, 4, 5, 6, 7].map((d) => {
          const { placed, lanes } = layoutDay(items.filter((i) => i.weekday === d));
          return (
            <div
              key={d}
              className="relative border-l border-sand-200"
              style={{
                height,
                backgroundImage: 'linear-gradient(to bottom, #f1f5f9 1px, transparent 1px)',
                backgroundSize: `100% ${60 * PX_PER_MIN}px`,
              }}
            >
              {placed.map(({ item, lane }) => {
                const top = Math.max(0, toMin(item.startTime) - DAY_START) * PX_PER_MIN;
                const h = Math.max(20, (toMin(item.endTime) - toMin(item.startTime)) * PX_PER_MIN);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onItemClick?.(item)}
                    className={`absolute overflow-hidden rounded-md p-1 text-left text-[11px] leading-tight ring-1 ${colorFor(item.colorKey)}`}
                    style={{ top, height: h, left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)` }}
                  >
                    <div className="font-semibold">{item.title}</div>
                    <div>
                      {item.startTime}–{item.endTime}
                    </div>
                    {item.subtitle && <div className="opacity-80">{item.subtitle}</div>}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** O'quvchining bir haftasi: 7 kun yonma-yon, darslar vaqt tartibida (soat chizig'isiz — ixcham). `dates` — dushanbadan boshlab. */
export function WeekStrip({ dates, items }: { dates: string[]; items: (GridItem & { date: string; moved: boolean })[] }) {
  const today = todayTashkent();
  return (
    <ol className="grid grid-cols-7 divide-x divide-sand-200 overflow-hidden rounded-(--radius-card) bg-white ring-1 ring-sand-200">
      {dates.map((d, i) => (
        <li key={d} className={cx('min-h-28 min-w-0 p-1 xl:p-2', d === today && 'bg-brand-50')}>
          <p className={cx('mb-2 text-center text-xs font-semibold', d === today ? 'text-brand-700' : 'text-ink-muted')}>
            <span className="max-xl:hidden">{uz.weekdays[i + 1]}</span>
            <span className="xl:hidden">{uz.weekdaysShort[i + 1]}</span>
            <span className="block font-normal tabular-nums">{formatDateOnly(d).slice(0, 5)}</span>
          </p>
          <ul className="space-y-1.5">
            {items
              .filter((x) => x.date === d)
              .sort((a, b) => a.startTime.localeCompare(b.startTime))
              .map((x) => (
                <li key={x.id} className={`rounded-md p-1.5 text-[11px] leading-tight wrap-anywhere ring-1 ${colorFor(x.colorKey)}`}>
                  <p className="font-semibold">{x.title}</p>
                  <p>
                    {x.startTime}–{x.endTime}
                  </p>
                  {x.subtitle && <p className="opacity-80">{x.subtitle}</p>}
                  {x.moved && <p className="font-semibold">{uz.lessonMove.moved}</p>}
                </li>
              ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

/** Oddiy ro'yxat: "Dushanba 14:00–16:00 · 101-xona" */
export function SlotList({ slots, fallbackRoom }: { slots: SlotRow[]; fallbackRoom?: string | null }) {
  if (!slots.length) return <p className="text-sm text-sand-500">{uz.admin.noSlots}</p>;
  return (
    <ul className="space-y-1 text-sm">
      {slots.map((s) => (
        <li key={s.id}>
          <div className="flex justify-between gap-3">
            <span className="font-medium">{uz.weekdays[s.weekday]}</span>
            <span className="text-ink-muted">
              {s.startTime}–{s.endTime}
              {(s.room?.name ?? fallbackRoom) && ` · ${s.room?.name ?? fallbackRoom}`}
              {s.assistant && ` · ${s.assistant.firstName} ${s.assistant.lastName} (${uz.assistant.badge})`}
            </span>
          </div>
          {s.moves
            ?.filter((m) => dayOf(m.toDate) >= todayTashkent())
            .map((m) => (
              <p key={m.id} className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-amber-700">
                <span className="line-through">{formatDateOnly(m.fromDate)}</span>
                <ArrowRight className="size-3" aria-hidden />
                {formatDateOnly(m.toDate)} {m.startTime}–{m.endTime}
                {m.room && ` · ${m.room.name}`}
              </p>
            ))}
        </li>
      ))}
    </ul>
  );
}
