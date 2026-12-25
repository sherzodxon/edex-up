'use client';

import { DndContext, MouseSensor, TouchSensor, useDraggable, useSensor, useSensors, type DragMoveEvent } from '@dnd-kit/core';
import { CircleAlert } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { dragTimes, lanesOf, toMinutes, toTime } from '@edex/shared';
import { toast } from '../feedback';
import { cx } from '../ui';

const PX = 2; // bir daqiqa
const HEAD = 136;
/** Ish vaqti; dars undan tashqarida bo'lsa jadval kengayadi */
export const OPEN = 8 * 60;
export const CLOSE = 20 * 60;

type Item = { key: string; rowId: string; name: string; startTime: string; endTime: string; locked?: boolean };
export type Drop = { rowId: string; startTime: string; endTime: string };
type Edge = 'start' | 'end' | null;
type Draft = Drop & { key: string; name: string; lane: number; clash: string | null };

type Props<T extends Item> = {
  label: string;
  /** `closed` — bu qatorga tashlab bo'lmaydi */
  rows: { id: string; head: ReactNode; closed?: boolean; tone?: string }[];
  items: T[];
  /** bitta yo'lak balandligi */
  lane: number;
  /** almashsa birinchi darsga aylantiriladi */
  scrollKey: string;
  clashOf: (item: T, to: Drop) => string | null;
  card: (item: T) => ReactNode;
  /** `to` — surilgan yoki chetidan tortilgan bo'lsa */
  onOpen: (item: T, to?: Drop) => void;
};

/** Qator × soat jadvali (qator — xona yoki kun). Kartani boshqa qator/vaqtga surish, chetidan tortib uzaytirish; saqlash — ochiladigan oynada. */
export function TimeGrid<T extends Item>({ label, rows, items, lane, scrollKey, clashOf, card, onOpen }: Props<T>) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const from = Math.min(OPEN, ...items.map((l) => Math.floor(toMinutes(l.startTime) / 60) * 60));
  const to = Math.max(CLOSE, ...items.map((l) => Math.ceil(toMinutes(l.endTime) / 60) * 60));
  const at = (x: { startTime: string; endTime: string }) => ({ left: (toMinutes(x.startTime) - from) * PX, width: (toMinutes(x.endTime) - toMinutes(x.startTime)) * PX });

  const first = Math.min(...items.map((l) => toMinutes(l.startTime)));
  useEffect(() => {
    if (Number.isFinite(first)) box.current?.scrollTo({ left: Math.max(0, (first - from) * PX - 40) });
  }, [scrollKey]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );

  // tez surilganda dnd-kit'ning `over`i bir qadam orqada qoladi: qator ularning hozirgi joyidan olinadi
  const pointerY = useRef(0);
  function rowAt(y: number) {
    for (const el of box.current?.querySelectorAll<HTMLElement>('[data-row]') ?? []) {
      const b = el.getBoundingClientRect();
      if (y >= b.top && y < b.bottom) return { id: el.dataset.row!, lane: Math.floor((y - b.top) / lane) };
    }
  }

  function draftOf({ active: a, delta }: DragMoveEvent): { item: T; next: Draft } | null {
    const { key, edge } = a.data.current as { key: string; edge: Edge };
    const item = items.find((x) => x.key === key);
    if (!item) return null;
    const over = rowAt(pointerY.current);
    // yopiq qatorda yoki jadvaldan tashqarida — o'z qatori qoladi
    const free = !edge && over && !rows.find((r) => r.id === over.id)?.closed;
    const drop = { ...dragTimes(item, delta.x / PX, edge, from, to), rowId: free ? over.id : item.rowId };
    return { item, next: { ...drop, key, name: item.name, lane: over?.id === drop.rowId ? over.lane : 0, clash: clashOf(item, drop) } };
  }

  const same = (a: Drop, b: Drop) => a.startTime === b.startTime && a.endTime === b.endTime && a.rowId === b.rowId;

  // tez qo'yib yuborilsa dnd-kit oxirgi onDragMove'ni onDragEnd'dan keyin yuboradi: nishon qolib ketmasin
  const dragging = useRef(false);
  const stop = () => {
    dragging.current = false;
    setDraft(null);
  };

  function onMove(e: DragMoveEvent) {
    if (!dragging.current) return;
    const next = draftOf(e)?.next ?? null;
    setDraft((d) => (d && next && d.key === next.key && d.lane === next.lane && same(d, next) ? d : next));
  }

  function onEnd(e: DragMoveEvent) {
    stop();
    const d = draftOf(e);
    if (!d || same(d.next, d.item)) return;
    const { startTime, endTime, rowId, clash } = d.next;
    if (clash) return toast.error(clash);
    onOpen(d.item, { startTime, endTime, rowId });
  }

  useEffect(() => {
    const track = (e: MouseEvent | TouchEvent) => {
      pointerY.current = 'touches' in e ? (e.touches[0]?.clientY ?? pointerY.current) : e.clientY;
    };
    // capture: dnd-kit hodisasidan oldin yangilansin
    window.addEventListener('mousemove', track, true);
    window.addEventListener('mouseup', track, true);
    window.addEventListener('touchmove', track, { capture: true, passive: true });
    window.addEventListener('touchstart', track, { capture: true, passive: true });
    return () => {
      window.removeEventListener('mousemove', track, true);
      window.removeEventListener('mouseup', track, true);
      window.removeEventListener('touchmove', track, true);
      window.removeEventListener('touchstart', track, true);
    };
  }, []);

  return (
    <DndContext id="time-grid" sensors={sensors} onDragStart={() => void (dragging.current = true)} onDragMove={onMove} onDragEnd={onEnd} onDragCancel={stop}>
      <div ref={box} className="scrollbar-thin relative max-h-[max(24rem,calc(100dvh-var(--grid-top,19rem)))] overflow-auto rounded-(--radius-card) bg-white ring-1 ring-sand-200 max-sm:hidden">
        <div style={{ width: HEAD + (to - from) * PX }}>
          <div className="sticky top-0 z-30 flex h-10 border-b border-sand-200 bg-white">
            <div className="sticky left-0 z-10 grid shrink-0 place-items-center border-r border-sand-200 bg-white text-xs font-medium text-ink-muted" style={{ width: HEAD }}>
              {label}
            </div>
            <div className="relative flex-1">
              {Array.from({ length: (to - from) / 30 }, (_, i) => from + i * 30).map((m) => (
                <span key={m} className={cx('absolute top-1/2 -translate-y-1/2 pl-1.5 text-xs tabular-nums', m % 60 ? 'text-sand-500' : 'font-semibold text-ink')} style={{ left: (m - from) * PX }}>
                  {toTime(m)}
                </span>
              ))}
            </div>
          </div>
          {rows.map((r) => {
            const { placed, lanes } = lanesOf(items.filter((l) => l.rowId === r.id));
            const ghost = draft?.rowId === r.id ? draft : null;
            return (
              <div key={r.id} className="flex border-b border-sand-200 last:border-b-0" style={{ height: lanes * lane }}>
                <div className={cx('sticky left-0 z-20 shrink-0 border-r border-sand-200 px-3', r.tone ?? 'bg-white')} style={{ width: HEAD }}>
                  {/* baland qatorda ham sarlavha ko'rinib tursin */}
                  <div className="sticky top-10 flex flex-col justify-center gap-1" style={{ height: lane }}>
                    {r.head}
                  </div>
                </div>
                <div
                  data-row={r.id}
                  className={cx('relative flex-1', r.tone)}
                  style={{
                    backgroundImage: 'linear-gradient(to right, var(--color-sand-200) 1px, transparent 1px), linear-gradient(to right, var(--color-sand-100) 1px, transparent 1px)',
                    backgroundSize: `${60 * PX}px 100%, ${30 * PX}px 100%`,
                  }}
                >
                  {placed.map(({ item: l, lane: i }) => (
                    <div key={l.key} className="absolute p-1" style={{ ...at(l), top: i * lane, height: lane }}>
                      <DraggableCard id={l.key} locked={l.locked} faded={draft?.key === l.key} onOpen={() => onOpen(l)}>
                        {card(l)}
                      </DraggableCard>
                    </div>
                  ))}
                  {ghost && (
                    <div className="pointer-events-none absolute z-10 p-1" style={{ ...at(ghost), top: Math.min(ghost.lane, lanes - 1) * lane, height: lane }}>
                      <div className={cx('h-full overflow-hidden rounded-lg border-2 border-dashed px-2 py-1 text-xs leading-tight shadow-xl', ghost.clash ? 'border-alert-500 bg-alert-50 text-alert-600' : 'border-brand-600 bg-brand-50 text-brand-800')}>
                        <span className="block text-sm font-semibold tabular-nums">
                          {ghost.startTime}–{ghost.endTime}
                        </span>
                        {ghost.clash ? (
                          <span className="flex gap-1 font-medium">
                            <CircleAlert className="size-3.5 shrink-0" aria-hidden />
                            {ghost.clash}
                          </span>
                        ) : (
                          <span className="line-clamp-2">{ghost.name}</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </DndContext>
  );
}

function DraggableCard({ id, locked, faded, onOpen, children }: { id: string; locked?: boolean; faded: boolean; onOpen: () => void; children: ReactNode }) {
  const { listeners, setNodeRef } = useDraggable({ id, data: { key: id, edge: null }, disabled: locked });
  return (
    <div className={cx('group/card relative h-full', faded && 'opacity-40')}>
      {/* klaviaturada: Enter — oyna (surish o'rniga hammasi shu yerda) */}
      <button
        ref={setNodeRef}
        type="button"
        {...listeners}
        onClick={onOpen}
        className={cx('block h-full w-full rounded-lg text-left select-none [-webkit-touch-callout:none]', !locked && 'cursor-grab touch-manipulation active:cursor-grabbing')}
      >
        {children}
      </button>
      {!locked && (
        <>
          <Handle id={id} edge="start" />
          <Handle id={id} edge="end" />
        </>
      )}
    </div>
  );
}

function Handle({ id, edge }: { id: string; edge: 'start' | 'end' }) {
  const { listeners, setNodeRef } = useDraggable({ id: `${id}:${edge}`, data: { key: id, edge } });
  return (
    <span
      ref={setNodeRef}
      {...listeners}
      aria-hidden
      className={cx('absolute inset-y-0 grid w-3 cursor-ew-resize touch-manipulation place-items-center', edge === 'start' ? 'left-0' : 'right-0')}
    >
      <span className="h-6 w-1 rounded-full bg-ink/40 opacity-0 transition-opacity group-hover/card:opacity-100" />
    </span>
  );
}
