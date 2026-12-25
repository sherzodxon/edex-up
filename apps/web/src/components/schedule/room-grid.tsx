'use client';

import {
  DndContext,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useSensor,
  useSensors,
  type DragMoveEvent,
} from '@dnd-kit/core';
import { BookOpenCheck, CircleAlert, UserRound, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { busyShare, dragTimes, findConflicts, lanesOf, toMinutes, toTime, uz, type Room } from '@edex/shared';
import { textAttrs } from '@/lib/bidi';
import { fullName } from '@/lib/options';
import { toast } from '../feedback';
import { cx } from '../ui';
import { daysLabel, teacherOf, type Change, type Lesson, type LiveSlot, type Tone } from './model';

const t = uz.roomGrid;
const PX = 2; // bir daqiqa
const HEAD = 136;
const LANE = 100;
const NO_ROOM = 'none';
/** Bandlik shu ish vaqti ichida hisoblanadi; jadval kerak bo'lsa kengayadi */
export const OPEN = 8 * 60;
export const CLOSE = 20 * 60;
type Edge = 'start' | 'end' | null;
type Draft = Change & { key: string; name: string; clash: string | null };

/** Yangi vaqt/xona band bo'lsa — sababi (server ham xuddi shuni tekshiradi) */
export function clashOf(slots: LiveSlot[], change: Change, all: LiveSlot[]): string | null {
  const ids = new Set(slots.map((s) => s.id));
  const others = all.filter((s) => !ids.has(s.id));
  for (const s of slots) {
    const hit = findConflicts({ ...s, ...change }, others)[0];
    if (hit) return uz.errors.scheduleConflict(hit.kind, hit.slot.groupName, uz.weekdays[hit.slot.weekday], hit.slot.startTime, hit.slot.endTime);
  }
  return null;
}

type Props = {
  rooms: Room[];
  days: readonly number[];
  /** filtrdan o'tgan kartalar */
  lessons: Lesson[];
  /** hamma darslar: to'qnashuv va bandlik filtrga bog'liq emas */
  all: LiveSlot[];
  tone: (courseId?: string) => Tone;
  onOpen: (l: Lesson, change?: Change) => void;
};

/** Xona × soat. Kartani surib boshqa xona/vaqtga, chetidan tortib uzaytirish; saqlash — ochiladigan oynada. */
export function RoomGrid({ rooms, days, lessons, all, tone, onOpen }: Props) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const from = Math.min(OPEN, ...lessons.map((l) => Math.floor(toMinutes(l.startTime) / 60) * 60));
  const to = Math.max(CLOSE, ...lessons.map((l) => Math.ceil(toMinutes(l.endTime) / 60) * 60));
  const width = (to - from) * PX;
  const rows = [...rooms.map((r) => ({ id: r.id, room: r as Room | null })), ...(lessons.some((l) => !l.roomId) ? [{ id: NO_ROOM, room: null }] : [])];

  // kun almashsa birinchi dars ko'rinib tursin
  const first = Math.min(...lessons.map((l) => toMinutes(l.startTime)));
  const dayKey = days.join();
  useEffect(() => {
    if (Number.isFinite(first)) box.current?.scrollTo({ left: Math.max(0, (first - from) * PX - 40) });
  }, [dayKey]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );

  // tez surilganda dnd-kit'ning `over`i bir qadam orqada qoladi: xona qatorlarning hozirgi joyidan olinadi
  const pointerY = useRef(0);
  const roomAt = (y: number) =>
    [...(box.current?.querySelectorAll<HTMLElement>('[data-room]') ?? [])].find((el) => {
      const b = el.getBoundingClientRect();
      return y >= b.top && y < b.bottom;
    })?.dataset.room;

  function draftOf({ active: a, delta }: DragMoveEvent): { lesson: Lesson; next: Draft } | null {
    const { key, edge } = a.data.current as { key: string; edge: Edge };
    const lesson = lessons.find((x) => x.key === key);
    if (!lesson) return null;
    const hovered = edge ? undefined : roomAt(pointerY.current);
    // «Xonasiz» qatoriga ko'chirib bo'lmaydi; jadvaldan chiqib ketsa o'z xonasi qoladi
    const change = { ...dragTimes(lesson, delta.x / PX, edge, from, to), roomId: hovered && hovered !== NO_ROOM ? hovered : lesson.roomId };
    return { lesson, next: { ...change, key, name: lesson.item.group.name, clash: clashOf(lesson.slots, change, all) } };
  }

  function onMove(e: DragMoveEvent) {
    const next = draftOf(e)?.next ?? null;
    setDraft((d) => (d && next && d.key === next.key && d.startTime === next.startTime && d.endTime === next.endTime && d.roomId === next.roomId ? d : next));
  }

  function onEnd(e: DragMoveEvent) {
    setDraft(null);
    const d = draftOf(e);
    if (!d) return;
    const { startTime, endTime, roomId, clash } = d.next;
    if (startTime === d.lesson.startTime && endTime === d.lesson.endTime && roomId === d.lesson.roomId) return;
    if (clash) return toast.error(clash);
    onOpen(d.lesson, { startTime, endTime, roomId });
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
    <DndContext
      id="rooms"
      sensors={sensors}
      onDragMove={onMove}
      onDragEnd={onEnd}
      onDragCancel={() => setDraft(null)}
    >
      <div ref={box} className="scrollbar-thin relative max-h-[max(24rem,calc(100dvh-19rem))] overflow-auto rounded-(--radius-card) bg-white ring-1 ring-sand-200 max-sm:hidden">
        <div style={{ width: HEAD + width }}>
          <div className="sticky top-0 z-30 flex h-10 border-b border-sand-200 bg-white">
            <div className="sticky left-0 z-10 grid shrink-0 place-items-center border-r border-sand-200 bg-white text-xs font-medium text-ink-muted" style={{ width: HEAD }}>
              {t.room}
            </div>
            <div className="relative flex-1">
              {Array.from({ length: (to - from) / 30 }, (_, i) => from + i * 30).map((m) => (
                <span key={m} className={cx('absolute top-1/2 -translate-y-1/2 pl-1.5 text-xs tabular-nums', m % 60 ? 'text-sand-500' : 'font-semibold text-ink')} style={{ left: (m - from) * PX }}>
                  {toTime(m)}
                </span>
              ))}
            </div>
          </div>
          {rows.map(({ id, room }) => (
            <Row
              key={id}
              id={id}
              room={room}
              days={days}
              all={all}
              from={from}
              lessons={lessons.filter((l) => (l.roomId ?? NO_ROOM) === id)}
              tone={tone}
              onOpen={onOpen}
              draft={draft}
              ghost={draft && (draft.roomId ?? NO_ROOM) === id ? draft : null}
            />
          ))}
        </div>
      </div>
    </DndContext>
  );
}

function Row({ id, room, days, all, from, lessons, tone, onOpen, draft, ghost }: Pick<Props, 'days' | 'all' | 'lessons' | 'tone' | 'onOpen'> & { id: string; room: Room | null; from: number; draft: Draft | null; ghost: Draft | null }) {
  const { placed, lanes } = lanesOf(lessons);
  const mine = all.filter((s) => (s.roomId ?? NO_ROOM) === id && days.includes(s.weekday));
  const busy = Math.round(busyShare(mine, days, OPEN, CLOSE) * 100);
  const fill = room && mine.length ? Math.round((mine.reduce((a, s) => a + s.item.group.students, 0) / (mine.length * room.capacity)) * 100) : null;
  const at = (x: { startTime: string; endTime: string }) => ({ left: (toMinutes(x.startTime) - from) * PX, width: (toMinutes(x.endTime) - toMinutes(x.startTime)) * PX });

  return (
    <div className="flex border-b border-sand-200 last:border-b-0" style={{ height: lanes * LANE }}>
      <div className="sticky left-0 z-20 flex shrink-0 flex-col justify-center gap-1 border-r border-sand-200 bg-white px-3" style={{ width: HEAD }}>
        <span className="text-sm font-semibold wrap-anywhere">{room?.name ?? t.noRoom}</span>
        {room && (
          <>
            <span className="h-1.5 overflow-hidden rounded-full bg-sand-100" title={t.busyHint(toTime(OPEN), toTime(CLOSE))}>
              <span className="block h-full rounded-full bg-brand-600" style={{ width: `${busy}%` }} />
            </span>
            <span className="text-xs text-ink-muted tabular-nums">{t.busy(busy)}</span>
            <span className="text-xs text-ink-muted tabular-nums">{[t.seats(room.capacity), fill !== null && t.fill(fill)].filter(Boolean).join(', ')}</span>
          </>
        )}
      </div>
      <div
        data-room={id}
        className="relative flex-1"
        style={{
          backgroundImage: 'linear-gradient(to right, var(--color-sand-200) 1px, transparent 1px), linear-gradient(to right, var(--color-sand-100) 1px, transparent 1px)',
          backgroundSize: `${60 * PX}px 100%, ${30 * PX}px 100%`,
        }}
      >
        {placed.map(({ item: l, lane }) => (
          <div key={l.key} className="absolute p-1" style={{ ...at(l), top: lane * LANE, height: LANE }}>
            <DraggableCard lesson={l} tone={tone(l.item.group.course?.id)} seats={room?.capacity ?? null} days={days} faded={draft?.key === l.key} onOpen={() => onOpen(l)} />
          </div>
        ))}
        {ghost && (
          <div className="pointer-events-none absolute inset-y-0 z-10 p-1" style={at(ghost)}>
            <div className={cx('h-full overflow-hidden rounded-lg border-2 border-dashed px-2 py-1.5 text-xs leading-tight shadow-xl', ghost.clash ? 'border-alert-500 bg-alert-50 text-alert-600' : 'border-brand-600 bg-brand-50 text-brand-800')}>
              <span className="block text-sm font-semibold tabular-nums">
                {ghost.startTime}–{ghost.endTime}
              </span>
              {ghost.clash ? (
                <span className="mt-1 flex gap-1 font-medium">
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
}

function DraggableCard({ lesson: l, faded, onOpen, ...body }: { lesson: Lesson; tone: Tone; seats: number | null; days: readonly number[]; faded: boolean; onOpen: () => void }) {
  const { listeners, setNodeRef } = useDraggable({ id: l.key, data: { key: l.key, edge: null } });
  return (
    <div className={cx('group/card relative h-full', faded && 'opacity-40')}>
      {/* klaviaturada: Enter — oyna (surish o'rniga vaqt va xona shu yerda) */}
      <button
        ref={setNodeRef}
        type="button"
        {...listeners}
        onClick={onOpen}
        className="block h-full w-full cursor-grab touch-manipulation rounded-lg text-left select-none [-webkit-touch-callout:none] active:cursor-grabbing"
      >
        <CardBody lesson={l} {...body} />
      </button>
      <Handle id={l.key} edge="start" />
      <Handle id={l.key} edge="end" />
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

export function CardBody({ lesson: l, tone, seats, days }: { lesson: Lesson; tone: Tone; seats: number | null; days: readonly number[] }) {
  const { group } = l.item;
  const teacher = teacherOf(l.item);
  const over = seats !== null && group.students > seats;
  const partial = days.length > 1 && l.slots.length < days.length;
  return (
    <div className={cx('flex h-full flex-col overflow-hidden rounded-lg border-l-4 px-2 py-1.5 text-xs leading-tight ring-1', tone.card)}>
      <span {...textAttrs(group.name)} title={group.name} className="line-clamp-2 text-[13px] font-semibold text-ink">
        {group.name}
      </span>
      {group.course && <span className={cx('truncate font-medium', tone.text)}>{group.course.name}</span>}
      {teacher && (
        <span className="mt-0.5 flex items-center gap-1 text-ink-soft" title={fullName(teacher)}>
          <UserRound className="size-3 shrink-0" aria-hidden />
          <span className="truncate">{fullName(teacher)}</span>
        </span>
      )}
      <span className="mt-auto flex flex-wrap items-center gap-x-2 text-ink-soft tabular-nums">
        <span className="font-medium">
          {partial && `${daysLabel(l.slots)} `}
          {l.startTime}–{l.endTime}
        </span>
        <span title={over ? t.overfull(group.students, seats) : t.students(group.students)} className={cx('inline-flex items-center gap-0.5', over && 'font-semibold text-alert-600')}>
          <Users className="size-3" aria-hidden />
          {group.students}
        </span>
        <span title={t.held(group.held)} className="inline-flex items-center gap-0.5">
          <BookOpenCheck className="size-3" aria-hidden />
          {group.held}
        </span>
      </span>
    </div>
  );
}
