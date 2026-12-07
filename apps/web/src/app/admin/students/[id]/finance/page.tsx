'use client';

import { ArrowRight, CalendarX } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { excusedCreateSchema, uz, type StudentFinance, type StudentRow } from '@edex/shared';
import { EntityForm } from '@/components/entity-form';
import { StudentFinanceView } from '@/components/finance-views';
import { Button, ErrorText, PageHeader, Spinner, BackLink } from '@/components/ui';
import { api } from '@/lib/api';
import { promptDialog, toast } from '@/components/feedback';

const t = uz.finance;

export default function AdminStudentFinance() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const q = useQuery({ queryKey: ['/admin/finance/students', id], queryFn: () => api.get<StudentFinance>(`/admin/finance/students/${id}`) });
  const student = useQuery({ queryKey: ['/admin/students', id], queryFn: () => api.get<StudentRow>(`/admin/students/${id}`) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['/admin/finance/students', id] });

  async function voidExcused(excusedId: string) {
    const reason = await promptDialog({ title: t.voidReason, required: true, tone: 'danger', confirmLabel: uz.common.yes });
    if (!reason) return;
    await api.post(`/admin/finance/excused/${excusedId}/void`, { reason }).catch(toast.error);
    refresh();
  }

  return (
    <>
      <BackLink href="/admin/debtors" label={uz.nav.debtors} />
      <PageHeader title={t.finance} />
      {q.isLoading && <Spinner />}
      <ErrorText>{q.error?.message}</ErrorText>
      {q.data && (
        <StudentFinanceView
          data={q.data}
          onVoidExcused={voidExcused}
          excusedActions={
            <Button size="sm" onClick={() => setAdding(true)}>
              <CalendarX className="size-4" aria-hidden />
              {t.newExcused}
            </Button>
          }
          actions={
            <Link href="/admin/payments" className="text-sm font-medium text-brand-700 hover:underline">
              {t.newPayment} <ArrowRight className="inline size-4" aria-hidden />
            </Link>
          }
        />
      )}

      {adding && (
        <EntityForm
          title={t.newExcused}
          fields={[
            {
              name: 'groupId',
              label: t.group,
              type: 'select',
              options: (student.data?.studentGroups ?? []).map((g) => ({ value: g.group.id, label: g.group.name })),
            },
            { name: 'date', label: t.excusedDate, type: 'date' },
            { name: 'reason', label: t.excusedReason },
          ]}
          initial={{ groupId: student.data?.studentGroups[0]?.group.id ?? '' }}
          schema={excusedCreateSchema.omit({ studentId: true })}
          onSubmit={async (data) => {
            await api.post('/admin/finance/excused', { ...(data as object), studentId: id });
            setAdding(false);
            refresh();
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </>
  );
}
