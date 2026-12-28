'use client';

import { Phone, Users } from 'lucide-react';

import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { formatPhone, uz, type GroupDetail } from '@edex/shared';
import { GroupContent } from '@/components/lms/group-content';
import { BackLink, Card, EmptyState, ErrorText, PageHeader, Skeleton } from '@/components/ui';
import { LessonMoves, MoveLessonButton } from '@/components/lesson-moves';
import { SlotList } from '@/components/week-grid';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fullName } from '@/lib/options';

export default function TeacherGroupDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const group = useQuery({ queryKey: ['/teacher/groups', id], queryFn: () => api.get<GroupDetail>(`/teacher/groups/${id}`) });

  if (group.isLoading) return <Skeleton kind="detail" />;
  if (!group.data) return <ErrorText>{group.error?.message ?? uz.errors.notFound}</ErrorText>;
  const g = group.data;

  // yordamchi ustoz darsni ko'chira olmaydi
  const own = g.teacherId === user?.id;

  const students = (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <h2 className="mb-2 font-semibold">
          {uz.nav.students} ({g.students.length})
        </h2>
        {g.students.length === 0 && <EmptyState bare small icon={Users} text={uz.common.empty} />}
        <ol className="divide-y divide-sand-100">
          {g.students.map((m, i) => (
            <li key={m.studentId} className="flex justify-between gap-2 py-2 text-sm">
              <span className="min-w-0">
                <span className="mr-2 text-sand-400">{i + 1}.</span>
                <span className="font-medium">{fullName(m.student)}</span>
              </span>
              {m.student.phone && (
                <a href={`tel:${m.student.phone}`} aria-label={`${uz.journal.call}: ${fullName(m.student)}`} className="inline-flex shrink-0 items-center gap-1.5 self-start whitespace-nowrap text-brand-700 hover:underline">
                  <Phone className="size-3.5" aria-hidden />
                  {formatPhone(m.student.phone)}
                </a>
              )}
            </li>
          ))}
        </ol>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">{uz.fields.schedule}</h2>
        <SlotList slots={g.slots} fallbackRoom={g.room?.name} />
      </Card>
    </div>
  );

  return (
    <>
      <BackLink href="/teacher" label={uz.common.back} />
      <PageHeader title={`${g.name} · ${(g.course?.name ?? uz.lms.noCourse)}`} actions={own && g.status === 'ACTIVE' && <MoveLessonButton groupId={g.id} />} />
      <LessonMoves groupId={g.id} canManage={own} />
      <GroupContent groupId={g.id} courseType={g.course?.type} staff studentsTab={students} />
    </>
  );
}
