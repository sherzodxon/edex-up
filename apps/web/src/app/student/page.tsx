'use client';

import { ArrowRight, UsersRound } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { addDays, dayOf, lessonsOn, todayTashkent, uz, weekdayOf, type MyGroup } from '@edex/shared';
import { Badge, Card, EmptyState, ErrorText, PageHeader, Skeleton } from '@/components/ui';
import { TodayTopics } from '@/components/plan/today-card';
import { SlotList, WeekStrip } from '@/components/week-grid';
import { PersonalFoundation } from '@/components/foundation/personal-card';
import { StudentTodo } from '@/components/student-todo';
import { api } from '@/lib/api';
import { useHolidays } from '@/lib/holidays';
import { fullName } from '@/lib/options';

const f = uz.fields;

export default function StudentHome() {
  const holidays = useHolidays();
  const groups = useQuery({ queryKey: ['/student/groups'], queryFn: () => api.get<MyGroup[]>('/student/groups') });

  if (groups.isLoading || holidays.isLoading) return <Skeleton kind="stats" />;

  // shu hafta: vaqtincha ko'chirilgan darslar yangi joyida
  const today = todayTashkent();
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, 1 - weekdayOf(today) + i));
  const items = (groups.data ?? []).flatMap(({ group: g }) =>
    week.filter((date) => !holidays.data?.includes(date)).flatMap((date) =>
      lessonsOn(g.slots, date).map((s) => ({
        id: `${s.id}|${date}`,
        date,
        weekday: s.weekday,
        startTime: s.startTime,
        endTime: s.endTime,
        title: g.name,
        subtitle: s.room?.name ?? g.room?.name,
        colorKey: g.id,
        moved: !!s.moves?.some((m) => dayOf(m.toDate) === date),
      })),
    ),
  );

  return (
    <>
      <PageHeader title={uz.nav.dashboard} />
      <PersonalFoundation hasGroups={!!groups.data?.length} />
      <TodayTopics hrefBase="/student/groups" />
      <StudentTodo />
      {/* grid-cols-1: keng haftalik jadval telefonda sahifani yoyib yubormasin */}
      <div className="grid grid-cols-1 gap-4">
        <div className="space-y-3">
          <h2 className="font-semibold">{uz.nav.myGroups}</h2>
          <ErrorText>{groups.error?.message}</ErrorText>
          {groups.data?.length === 0 && <EmptyState icon={UsersRound} text={uz.student.noGroups} />}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {groups.data?.map(({ group: g, frozen }) => (
              <Card key={g.id}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold">{g.name}</h3>
                  <Link href={`/student/groups/${g.id}`} className="text-sm font-medium text-brand-700 hover:underline">
                    {uz.lms.openGroup} <ArrowRight className="inline size-4" aria-hidden />
                  </Link>
                </div>
                <p className="mb-3 text-sm text-sand-500">
                  {(g.course?.name ?? uz.lms.noCourse)} · {f.teacher}: {fullName(g.teacher)}
                </p>
                {frozen ? <Badge tone="amber">{uz.memberStatus.FROZEN}</Badge> : <SlotList slots={g.slots} fallbackRoom={g.room?.name} />}
              </Card>
            ))}
          </div>
        </div>

        {items.length > 0 && (
          // telefonda dars vaqtlari guruh kartasida bor
          <div className="max-md:hidden">
            <h2 className="mb-2 font-semibold">{uz.student.thisWeek}</h2>
            <WeekStrip items={items} dates={week} />
          </div>
        )}
      </div>
    </>
  );
}
