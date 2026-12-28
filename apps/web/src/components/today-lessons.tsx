'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Clock, MapPin, NotebookPen, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { addDays, dateOf, formatDateOnly, lessonsOn, todayTashkent, uz, weekdayOf, type GroupDetail, type TodayTopic } from '@edex/shared';
import { api } from '@/lib/api';
import { textAttrs } from '@/lib/bidi';
import { useHolidays } from '@/lib/holidays';
import { Card, cx, EmptyState } from './ui';

const t = uz.todayLessons;
type Group = Omit<GroupDetail, 'students'>;
const LOOK_AHEAD = 14;

/** Shu kungi darslar, vaqt bo'yicha (dam olish kuni, boshlanmagan va tugagan guruhlar chiqmaydi) */
function lessonsAt(groups: Group[], date: string, off: Set<string>) {
  if (off.has(date)) return [];
  return groups
    .filter((g) => g.status === 'ACTIVE' && dateOf(g.startDate) <= date && (!g.endDate || dateOf(g.endDate) >= date))
    .flatMap((g) => lessonsOn(g.slots, date).map((slot) => ({ g, slot })))
    .sort((a, b) => a.slot.startTime.localeCompare(b.slot.startTime));
}

/** Ustoz bosh sahifasi: bugungi darslar (mavzusi bilan, bosilsa — jurnal), bugun dars bo'lmasa — eng yaqini. */
export function TodayLessons({ groups }: { groups: Group[] }) {
  const holidays = useHolidays();
  const topics = useQuery({ queryKey: ['/me/today-topics'], queryFn: () => api.get<TodayTopic[]>('/me/today-topics') });
  if (!groups.length || holidays.isLoading) return null;
  const off = new Set(holidays.data);
  const today = todayTashkent();
  const now = new Date(Date.now() + 5 * 3600_000).toISOString().slice(11, 16);
  const mine = lessonsAt(groups, today, off);
  const nextDay = Array.from({ length: LOOK_AHEAD }, (_, i) => addDays(today, i + 1)).find((d) => lessonsAt(groups, d, off).length);
  const topicOf = (gid: string) => topics.data?.find((x) => x.groupId === gid);

  return (
    <section className="mb-6">
      <h2 className="mb-3 flex items-center gap-2 text-xl">
        <CalendarDays className="size-5 text-brand-600" aria-hidden />
        {t.title}
      </h2>
      {mine.length === 0 && <EmptyState small icon={CalendarDays} text={off.has(today) ? t.holiday : t.none} />}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {mine.map(({ g, slot }) => {
          const live = slot.startTime <= now && now < slot.endTime;
          const topic = topicOf(g.id)?.lesson;
          const room = slot.room?.name ?? g.room?.name;
          return (
            <Card key={slot.id} className={cx('flex flex-col gap-3', live && 'ring-2 ring-brand-500')}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-lg font-semibold">{g.name}</div>
                  <div className="truncate text-sm text-ink-muted">{g.course?.name ?? uz.lms.noCourse}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-mono text-lg font-semibold text-brand-700">{slot.startTime}</div>
                  <div className="font-mono text-xs text-ink-muted">{slot.endTime}</div>
                </div>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
                {live && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-brand-700">
                    <Clock className="size-4" aria-hidden />
                    {t.live}
                  </span>
                )}
                {room && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="size-4 text-ink-muted" aria-hidden />
                    {room}
                  </span>
                )}
              </div>
              {topic && (
                <Link href={`/teacher/groups/${g.id}?tab=plan`} className="flex items-start gap-1.5 text-sm font-medium hover:text-brand-700">
                  <Sparkles className="mt-0.5 size-4 shrink-0 text-brand-600" aria-label={uz.plan.todayTopic} />
                  <span {...textAttrs(topic.title)}>{topic.title}</span>
                </Link>
              )}
              <Link
                href={`/teacher/groups/${g.id}?tab=journal&date=${today}`}
                className="mt-auto inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
              >
                <NotebookPen className="size-4" aria-hidden />
                {t.open}
              </Link>
            </Card>
          );
        })}
      </div>
      {nextDay && (
        <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted">
          <span className="font-medium text-ink-soft">
            {t.next}: {uz.weekdays[weekdayOf(nextDay)]}, {formatDateOnly(nextDay)}
          </span>
          {lessonsAt(groups, nextDay, off).map(({ g, slot }) => (
            <Link key={slot.id} href={`/teacher/groups/${g.id}`} className="rounded-lg bg-white px-2 py-1 ring-1 ring-sand-200 hover:ring-brand-500">
              <span className="font-mono">{slot.startTime}</span> {g.name}
            </Link>
          ))}
        </p>
      )}
    </section>
  );
}
