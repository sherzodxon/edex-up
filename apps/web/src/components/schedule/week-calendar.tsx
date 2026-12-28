'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CalendarClock, CalendarX2, Lock, NotebookPen, Users } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { addDays, formatDateOnly, moveClash, todayTashkent, uz, weekdayOf, type MoveTo, type WeekLesson, type WeekView } from '@edex/shared';
import { api } from '@/lib/api';
import { textAttrs } from '@/lib/bidi';
import { fullName } from '@/lib/options';
import { ask, toast } from '../feedback';
import { MoveWeekLesson, restoreDialog } from '../lesson-moves';
import { Button, cx, EmptyState, ErrorText, Modal, Skeleton } from '../ui';
import { courseTones, type Tone } from './model';
import { TimeGrid } from './time-grid';

const t = uz.weekMoves;
const short = (d: string) => formatDateOnly(d).slice(0, 5);

function clashText(l: WeekLesson, to: MoveTo, view: WeekView) {
  const hit = moveClash(l, to, view.all, new Set(view.holidays.map((h) => h.date)), new Date());
  if (!hit) return null;
  if ('slot' in hit) return uz.errors.scheduleConflict(hit.kind, hit.slot.groupName, uz.weekdays[hit.slot.weekday], hit.slot.startTime, hit.slot.endTime);
  return uz.lessonMove.errors[hit.kind];
}

/** Kun × soat, aniq sanalar bilan: dars boshqa kunga surilsa — faqat o'sha bitta dars ko'chadi (`LessonMove`). */
export function WeekCalendar({ path, fits = () => true, tone, groupHref }: { path: string; /** berilsa: dars bosilganda avval «Jurnal / Ko'chirish» tanlovi chiqadi */ groupHref?: string; fits?: (l: WeekLesson) => boolean; tone?: (courseId?: string) => Tone }) {
  const qc = useQueryClient();
  const today = todayTashkent();
  const monday = addDays(today, 1 - weekdayOf(today));
  const [from, setFrom] = useState(monday);
  const [chosen, setChosen] = useState<WeekLesson | null>(null);
  const [picked, setPicked] = useState<{ lesson: WeekLesson; to?: MoveTo } | null>(null);
  const q = useQuery({ queryKey: [path, from], queryFn: () => api.get<WeekView>(`${path}?date=${from}`), placeholderData: keepPreviousData });
  const restore = useMutation({
    mutationFn: (l: WeekLesson) => api.delete(`/groups/${l.groupId}/moves/${l.moveId}`),
    onSuccess: () => {
      toast.success(uz.lessonMove.cancelled);
      setPicked(null);
      void qc.invalidateQueries();
    },
    onError: toast.error,
  });
  const askRestore = (l: WeekLesson) => ask(uz.lessonMove.cancelAsk(`${uz.weekdays[weekdayOf(l.fromDate)]}, ${formatDateOnly(l.fromDate)} ${l.oldStart}`), () => restore.mutate(l), restoreDialog);

  const view = q.data;
  const color = tone ?? courseTones((view?.lessons ?? []).map((l) => l.course?.id));
  const items = (view?.lessons ?? []).filter(fits).map((l) => ({ key: l.id, rowId: l.date, name: l.groupName, startTime: l.startTime, endTime: l.endTime, locked: !!l.locked, lesson: l }));
  const days = view ? Array.from({ length: 7 }, (_, i) => addDays(view.from, i)) : [];
  const holiday = (d: string) => view?.holidays.find((h) => h.date === d);

  function open(l: WeekLesson, to?: MoveTo) {
    if (groupHref && !to) return setChosen(l);
    move(l, to);
  }
  function move(l: WeekLesson, to?: MoveTo) {
    if (l.locked) return toast.info(t.locked[l.locked]);
    // ko'chirilgan dars o'z joyiga surilsa — ko'chirish bekor bo'ladi
    if (to && l.moveId && to.date === l.fromDate && to.startTime === l.oldStart && to.endTime === l.oldEnd) return askRestore(l);
    setPicked({ lesson: l, to });
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" aria-label={t.prev} title={t.prev} onClick={() => setFrom(addDays(from, -7))}>
          <ArrowLeft className="size-4" aria-hidden />
        </Button>
        <span className="min-w-28 text-center font-semibold tabular-nums" aria-live="polite">
          {short(from)} – {short(addDays(from, 6))}
        </span>
        <Button variant="secondary" size="sm" aria-label={t.next} title={t.next} onClick={() => setFrom(addDays(from, 7))}>
          <ArrowRight className="size-4" aria-hidden />
        </Button>
        {from !== monday && (
          <Button variant="ghost" size="sm" keepLabel onClick={() => setFrom(monday)}>
            {t.current}
          </Button>
        )}
      </div>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton kind="board" />}
      {view && (
        <div className={cx('transition-opacity', q.isPlaceholderData && 'pointer-events-none opacity-60')}>
          {!items.length && <EmptyState small icon={CalendarX2} text={t.empty} />}
          {items.length > 0 && (
            <TimeGrid
              label={t.day}
              lane={78}
              scrollKey={view.from}
              rows={days.map((d) => ({
                id: d,
                tone: holiday(d) ? 'bg-sand-100' : d === today ? 'bg-brand-50' : undefined,
                head: (
                  <>
                    <span className={cx('text-sm font-semibold', d === today && 'text-brand-800')}>{uz.weekdays[weekdayOf(d)]}</span>
                    <span className="text-xs text-ink-muted tabular-nums">{d === today ? `${short(d)} · ${uz.roomGrid.today}` : short(d)}</span>
                    {holiday(d) && <span className="truncate text-xs font-medium text-amber-700" title={holiday(d)!.title}>{holiday(d)!.title}</span>}
                  </>
                ),
              }))}
              items={items}
              clashOf={({ lesson }, to) => clashText(lesson, { ...to, date: to.rowId }, view)}
              card={({ lesson }) => <WeekCard lesson={lesson} tone={color(lesson.course?.id)} />}
              onOpen={({ lesson }, to) => open(lesson, to && { date: to.rowId, startTime: to.startTime, endTime: to.endTime })}
            />
          )}
          {/* telefonda keng jadval o'rniga kunlar ro'yxati */}
          <div className="space-y-4 sm:hidden">
            {days.map((d) => {
              const mine = items.filter((x) => x.rowId === d).sort((a, b) => a.startTime.localeCompare(b.startTime));
              if (!mine.length) return null;
              return (
                <section key={d}>
                  <h2 className={cx('mb-2 flex items-baseline justify-between font-semibold', d === today && 'text-brand-800')}>
                    {uz.weekdays[weekdayOf(d)]}
                    <span className="text-xs font-normal text-ink-muted tabular-nums">{short(d)}</span>
                  </h2>
                  <ul className="space-y-2">
                    {mine.map(({ lesson }) => (
                      <li key={lesson.id}>
                        <button type="button" onClick={() => open(lesson)} className="block h-20 w-full text-left">
                          <WeekCard lesson={lesson} tone={color(lesson.course?.id)} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
          {items.length > 0 && (
            <p className="mt-3 text-xs text-ink-muted">
              <span className="max-sm:hidden">{t.help}</span>
              <span className="sm:hidden">{groupHref ? t.phoneHelpOpen : t.phoneHelp}</span>
            </p>
          )}
        </div>
      )}
      {chosen && groupHref && (
        <Modal title={chosen.groupName} onClose={() => setChosen(null)}>
          <p className="mb-4 text-sm text-ink-muted">
            {uz.weekdays[weekdayOf(chosen.date)]}, {formatDateOnly(chosen.date)} · <span className="font-mono">{chosen.startTime}–{chosen.endTime}</span>
          </p>
          <div className="grid gap-2">
            <Link
              href={chosen.date <= today ? `${groupHref}/${chosen.groupId}?tab=journal&date=${chosen.date}` : `${groupHref}/${chosen.groupId}`}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
            >
              <NotebookPen className="size-4" aria-hidden />
              {chosen.date <= today ? t.openJournal : t.openGroup}
            </Link>
            {chosen.locked ? (
              <p className="flex items-start gap-2 rounded-xl bg-sand-100 p-3 text-sm text-ink-muted">
                <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
                {t.locked[chosen.locked]}
              </p>
            ) : (
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => {
                  setChosen(null);
                  move(chosen);
                }}
              >
                <CalendarClock className="size-4" aria-hidden />
                {uz.lessonMove.button}
              </Button>
            )}
          </div>
        </Modal>
      )}
      {picked && view && (
        <MoveWeekLesson lesson={picked.lesson} to={picked.to} rooms={view.rooms} onRestore={picked.lesson.moveId ? () => askRestore(picked.lesson) : undefined} onClose={() => setPicked(null)} />
      )}
    </>
  );
}

function WeekCard({ lesson: l, tone }: { lesson: WeekLesson; tone: Tone }) {
  return (
    <div className={cx('flex h-full flex-col overflow-hidden rounded-lg border-l-4 px-2 py-1.5 text-xs leading-tight ring-1', tone.card)}>
      <span className="flex items-center gap-1">
        <span {...textAttrs(l.groupName)} title={l.groupName} className="truncate text-[13px] font-semibold text-ink">
          {l.groupName}
        </span>
        {l.locked && <Lock className="ml-auto size-3 shrink-0 text-ink-muted" aria-label={t.locked[l.locked]} />}
      </span>
      <span className="truncate text-ink-soft">{[l.room?.name, l.teacher && fullName(l.teacher)].filter(Boolean).join(' · ')}</span>
      <span className="mt-auto flex items-center gap-x-2 text-ink-soft tabular-nums">
        <span className="font-medium">
          {l.startTime}–{l.endTime}
        </span>
        <span title={uz.roomGrid.students(l.students)} className="inline-flex items-center gap-0.5">
          <Users className="size-3" aria-hidden />
          {l.students}
        </span>
        {l.moveId && (
          <span title={`${uz.lessonMove.moved}: ${formatDateOnly(l.fromDate)} ${l.oldStart}`} className="inline-flex min-w-0 items-center gap-0.5 font-semibold text-amber-700">
            <CalendarClock className="size-3 shrink-0" aria-hidden />
            <span className="truncate">{uz.lessonMove.moved}</span>
          </span>
        )}
      </span>
    </div>
  );
}
