'use client';

import { ArrowRight, UsersRound } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { addDays, dayOf, formatDateOnly, formatPhone, lessonsOn, todayTashkent, uz, weekdayOf, type MyGroup, type StudentMe } from '@edex/shared';
import { Card, EmptyState, ErrorText, InfoRow, PageHeader, Skeleton } from '@/components/ui';
import { TodayTopics } from '@/components/plan/today-card';
import { SlotList, WeekStrip } from '@/components/week-grid';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';

const f = uz.fields;

export default function StudentHome() {
  const me = useQuery({ queryKey: ['/student/me'], queryFn: () => api.get<StudentMe>('/student/me') });
  const groups = useQuery({ queryKey: ['/student/groups'], queryFn: () => api.get<MyGroup[]>('/student/groups') });

  if (me.isLoading) return <Skeleton kind="stats" />;
  if (!me.data) return <ErrorText>{me.error?.message ?? uz.errors.notFound}</ErrorText>;
  const p = me.data.studentProfile;

  // shu hafta: vaqtincha ko'chirilgan darslar yangi joyida
  const today = todayTashkent();
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, 1 - weekdayOf(today) + i));
  const items = (groups.data ?? []).flatMap(({ group: g }) =>
    week.flatMap((date) =>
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
      <TodayTopics hrefBase="/student/groups" />
      <PageHeader title={uz.nav.dashboard} />
      {/* grid-cols-1: keng haftalik jadval telefonda sahifani yoyib yubormasin */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <h2 className="font-semibold">{uz.nav.myGroups}</h2>
          <ErrorText>{groups.error?.message}</ErrorText>
          {groups.data?.length === 0 && <EmptyState icon={UsersRound} text={uz.student.noGroups} />}
          <div className="grid gap-3 md:grid-cols-2">
            {groups.data?.map(({ group: g }) => (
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
                <SlotList slots={g.slots} fallbackRoom={g.room?.name} />
              </Card>
            ))}
          </div>
        </div>

        <Card>
          <h2 className="mb-2 text-lg font-semibold">{fullName(me.data)}</h2>
          <InfoRow label={f.phone} value={formatPhone(me.data.phone)} />
          <InfoRow label={f.birthDate} value={formatDateOnly(p?.birthDate)} />
          <InfoRow label={f.parentName} value={p?.parentName} />
          <InfoRow label={f.parentPhone} value={formatPhone(p?.parentPhone)} />
          <InfoRow label={f.status} value={p && uz.studentStatus[p.status]} />
        </Card>

        {items.length > 0 && (
          // telefonda dars vaqtlari guruh kartasida bor
          <div className="max-md:hidden lg:col-span-3">
            <h2 className="mb-2 font-semibold">{uz.student.thisWeek}</h2>
            <WeekStrip items={items} dates={week} />
          </div>
        )}
      </div>
    </>
  );
}
