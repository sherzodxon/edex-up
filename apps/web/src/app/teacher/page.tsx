'use client';

import { UsersRound } from 'lucide-react';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { uz, type GroupDetail } from '@edex/shared';
import { groupStatusTone } from '@/components/group/members';
import { Badge, Card, EmptyState, ErrorText, PageHeader, Skeleton } from '@/components/ui';
import { InstallCard } from '@/components/install-card';
import { TodayLessons } from '@/components/today-lessons';
import { ToGrade } from '@/components/to-grade';
import { MyTasks } from '@/components/staff-tasks';
import { PendingLessons } from '@/components/pending-lessons';
import { SlotList } from '@/components/week-grid';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function TeacherGroups() {
  const { user } = useAuth();
  const groups = useQuery({
    queryKey: ['/teacher/groups'],
    queryFn: () => api.get<Omit<GroupDetail, 'students'>[]>('/teacher/groups'),
  });

  return (
    <>
      <InstallCard banner />
      <TodayLessons groups={groups.data ?? []} />
      <MyTasks />
      <PendingLessons hrefBase="/teacher/groups" />
      <ToGrade />
      <PageHeader title={uz.nav.myGroups} />
      <ErrorText>{groups.error?.message}</ErrorText>
      {groups.isLoading && <Skeleton kind="cards" />}
      {groups.data?.length === 0 && <EmptyState icon={UsersRound} text={uz.teacher.noGroups} />}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {groups.data?.map((g) => (
          <Link key={g.id} href={`/teacher/groups/${g.id}`}>
            <Card className="h-full transition hover:ring-brand-600">
              <div className="mb-1 flex items-center justify-between">
                <h2 className="font-semibold">{g.name}</h2>
                <span className="flex gap-1">
                  {g.teacherId !== user?.id && <Badge tone="amber">{uz.assistant.badge}</Badge>}
                  <Badge tone={groupStatusTone[g.status]}>{uz.groupStatus[g.status]}</Badge>
                </span>
              </div>
              <p className="mb-3 text-sm text-sand-500">
                {(g.course?.name ?? uz.lms.noCourse)} · {uz.fields.studentsCount}: {g._count.students}
              </p>
              <SlotList slots={g.slots} fallbackRoom={g.room?.name} />
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
