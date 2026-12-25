'use client';

import { BookOpenCheck, UserRound, Users } from 'lucide-react';
import { busyShare, findConflicts, toTime, uz, type Room } from '@edex/shared';
import { textAttrs } from '@/lib/bidi';
import { fullName } from '@/lib/options';
import { cx } from '../ui';
import { daysLabel, teacherOf, type Change, type Lesson, type LiveSlot, type Tone } from './model';
import { CLOSE, OPEN, TimeGrid } from './time-grid';

const t = uz.roomGrid;
const NO_ROOM = 'none';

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

/** Xona × soat: doimiy jadval. */
export function RoomGrid({ rooms, days, lessons, all, tone, onOpen }: Props) {
  const items = lessons.map((l) => ({ ...l, rowId: l.roomId ?? NO_ROOM, name: l.item.group.name }));
  const change = (d: { rowId: string; startTime: string; endTime: string }): Change => ({ startTime: d.startTime, endTime: d.endTime, roomId: d.rowId === NO_ROOM ? null : d.rowId });
  return (
    <TimeGrid
      label={t.room}
      lane={100}
      scrollKey={days.join()}
      rows={[
        ...rooms.map((r) => ({ id: r.id, head: <RoomHead room={r} days={days} all={all} /> })),
        // «Xonasiz»ga ko'chirib bo'lmaydi
        ...(items.some((l) => !l.roomId) ? [{ id: NO_ROOM, closed: true, head: <span className="text-sm font-semibold">{t.noRoom}</span> }] : []),
      ]}
      items={items}
      clashOf={(l, to) => clashOf(l.slots, change(to), all)}
      card={(l) => <CardBody lesson={l} tone={tone(l.item.group.course?.id)} seats={rooms.find((r) => r.id === l.roomId)?.capacity ?? null} days={days} />}
      onOpen={(l, to) => onOpen(l, to && change(to))}
    />
  );
}

function RoomHead({ room, days, all }: { room: Room; days: readonly number[]; all: LiveSlot[] }) {
  const mine = all.filter((s) => s.roomId === room.id && days.includes(s.weekday));
  const busy = Math.round(busyShare(mine, days, OPEN, CLOSE) * 100);
  const fill = mine.length ? Math.round((mine.reduce((a, s) => a + s.item.group.students, 0) / (mine.length * room.capacity)) * 100) : null;
  return (
    <>
      <span className="text-sm font-semibold wrap-anywhere">{room.name}</span>
      <span className="h-1.5 overflow-hidden rounded-full bg-sand-100" title={t.busyHint(toTime(OPEN), toTime(CLOSE))}>
        <span className="block h-full rounded-full bg-brand-600" style={{ width: `${busy}%` }} />
      </span>
      <span className="text-xs text-ink-muted tabular-nums">{t.busy(busy)}</span>
      <span className="text-xs text-ink-muted tabular-nums">{[t.seats(room.capacity), fill !== null && t.fill(fill)].filter(Boolean).join(', ')}</span>
    </>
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
