'use client';

import { UsersRound } from 'lucide-react';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { uz, type GroupDetail } from '@edex/shared';
import { Badge, Card, EmptyState, ErrorText, PageHeader, Spinner } from '@/components/ui';
import { TodayTopics } from '@/components/plan/today-card';
import { SlotList } from '@/components/week-grid';
import { api } from '@/lib/api';

export default function TeacherGroups() {
  const groups = useQuery({
    queryKey: ['/teacher/groups'],
    queryFn: () => api.get<Omit<GroupDetail, 'students'>[]>('/teacher/groups'),
  });

  return (
    <>
      <TodayTopics hrefBase="/teacher/groups" />
      <PageHeader title={uz.nav.myGroups} />
      <ErrorText>{groups.error?.message}</ErrorText>
      {groups.isLoading && <Spinner />}
      {groups.data?.length === 0 && <EmptyState icon={UsersRound} text={uz.teacher.noGroups} />}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {groups.data?.map((g) => (
          <Link key={g.id} href={`/teacher/groups/${g.id}`}>
            <Card className="h-full transition hover:ring-brand-600">
              <div className="mb-1 flex items-center justify-between">
                <h2 className="font-semibold">{g.name}</h2>
                <Badge tone={g.status === 'ACTIVE' ? 'green' : 'slate'}>{uz.groupStatus[g.status]}</Badge>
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
