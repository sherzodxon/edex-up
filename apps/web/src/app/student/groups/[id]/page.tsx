'use client';

import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { uz, type GroupInfo } from '@edex/shared';
import { GroupContent } from '@/components/lms/group-content';
import { LessonMoves } from '@/components/lesson-moves';
import { ErrorText, PageHeader, Skeleton, BackLink } from '@/components/ui';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';

export default function StudentGroupPage() {
  const { id } = useParams<{ id: string }>();
  const group = useQuery({ queryKey: ['lms', id, 'info'], queryFn: () => api.get<GroupInfo>(`/groups/${id}`) });

  if (group.isLoading) return <Skeleton kind="detail" />;
  if (!group.data) return <ErrorText>{group.error?.message ?? uz.errors.notFound}</ErrorText>;
  const g = group.data;

  return (
    <>
      <BackLink href="/student" label={uz.common.back} />
      <PageHeader title={g.name} />
      <p className="-mt-2 mb-4 text-sm text-ink-muted">
        {g.course?.name ?? uz.lms.noCourse} · {uz.fields.teacher}: {fullName(g.teacher)}
      </p>
      <LessonMoves groupId={g.id} />
      <GroupContent groupId={g.id} courseType={g.course?.type} staff={false} />
    </>
  );
}
