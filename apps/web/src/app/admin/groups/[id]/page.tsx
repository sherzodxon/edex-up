'use client';

import { ArrowRight, Users } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import {
  formatDateOnly,
  formatDateTashkent,
  formatPhone,
  formatSum,
  groupStudentAddSchema,
  todayTashkent,
  uz,
  type GroupDetail,
  type StudentRow,
} from '@edex/shared';
import { EntityForm } from '@/components/entity-form';
import { GroupContent } from '@/components/lms/group-content';
import { BackLink, Badge, Button, Card, EmptyState, ErrorText, InfoRow, PageHeader, Spinner } from '@/components/ui';
import { SlotList } from '@/components/week-grid';
import { api } from '@/lib/api';
import { fullName, useAll } from '@/lib/options';
import { ask, toast } from '@/components/feedback';

const f = uz.fields;

export default function GroupDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const key = `/admin/groups/${id}`;
  const group = useQuery({ queryKey: ['/admin/groups', id], queryFn: () => api.get<GroupDetail>(key) });
  const students = useAll<StudentRow>('/admin/students');

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['/admin/groups'] });
    qc.invalidateQueries({ queryKey: ['/admin/students'] });
  };
  const remove = useMutation({
    mutationFn: (studentId: string) => api.delete(`${key}/students/${studentId}`),
    onSuccess: refresh,
    onError: toast.error,
  });

  if (group.isLoading) return <Spinner />;
  if (!group.data) return <ErrorText>{group.error?.message ?? uz.errors.notFound}</ErrorText>;
  const g = group.data;
  const memberIds = new Set(g.students.map((s) => s.studentId));
  const candidates = (students.data ?? [])
    .filter((s) => !memberIds.has(s.id))
    .map((s) => ({ value: s.id, label: `${fullName(s)} · ${formatPhone(s.phone)}` }));

  return (
    <>
      <BackLink href="/admin/groups" label={uz.common.back} />
      <PageHeader
        title={g.name}
        actions={<Button onClick={() => setAdding(true)}>{uz.admin.addStudent}</Button>}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <h2 className="mb-2 font-semibold">{uz.admin.groupInfo}</h2>
          <InfoRow label={f.course} value={(g.course?.name ?? uz.lms.noCourse)} />
          <InfoRow label={f.teacher} value={fullName(g.teacher)} />
          <InfoRow label={f.room} value={g.room?.name} />
          <InfoRow label={f.monthlyPrice} value={formatSum(g.monthlyPrice)} />
          <InfoRow label={f.startDate} value={formatDateOnly(g.startDate)} />
          <InfoRow label={f.endDate} value={formatDateOnly(g.endDate)} />
          <InfoRow
            label={f.status}
            value={<Badge tone={g.status === 'ACTIVE' ? 'green' : 'slate'}>{uz.groupStatus[g.status]}</Badge>}
          />
        </Card>

        <Card>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-semibold">{f.schedule}</h2>
            <Link href="/admin/schedule" className="text-sm text-brand-700 hover:underline">
              {uz.nav.schedule} <ArrowRight className="inline size-4" aria-hidden />
            </Link>
          </div>
          <SlotList slots={g.slots} fallbackRoom={g.room?.name} />
        </Card>

        <Card className="lg:col-span-3">
          <h2 className="mb-2 font-semibold">
            {uz.nav.students} ({g.students.length})
          </h2>
          {g.students.length === 0 ? (
            <EmptyState bare small icon={Users} text={uz.common.empty} />
          ) : (
            <ul className="divide-y divide-sand-100">
              {g.students.map((m) => (
                <li key={m.studentId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <div>
                    <div className="font-medium">{fullName(m.student)}</div>
                    <div className="text-xs text-sand-500">
                      {formatPhone(m.student.phone)} · {f.joinedAt}: {formatDateTashkent(m.joinedAt)}
                      {m.discountPercent > 0 && ` · ${f.discountPercent}: ${m.discountPercent}%`}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => ask(uz.admin.confirmRemoveStudent, () => remove.mutate(m.studentId))}
                  >
                    {uz.admin.removeStudent}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6">
        <GroupContent groupId={g.id} courseType={g.course?.type} staff />
      </div>

      {adding && (
        <EntityForm
          title={uz.admin.addStudent}
          fields={[
            { name: 'studentId', label: f.student, type: 'select', options: candidates },
            { name: 'discountPercent', label: f.discountPercent, type: 'number' },
            { name: 'joinedAt', label: f.joinedAt, type: 'date', hint: uz.admin.joinedAtHint },
          ]}
          initial={{ discountPercent: '0', joinedAt: todayTashkent() }}
          schema={groupStudentAddSchema}
          onSubmit={async (data) => {
            await api.post(`${key}/students`, data);
            setAdding(false);
            refresh();
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </>
  );
}
