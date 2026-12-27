'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, CalendarX } from 'lucide-react';
import { useState } from 'react';
import { adminCan, excusedCreateSchema, uz, type StudentFinance, type StudentRow } from '@edex/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { EntityForm } from '../entity-form';
import { promptDialog, toast } from '../feedback';
import { StudentFinanceView } from '../finance-views';
import { ReceiptButton } from '../receipt-modal';
import { Button, ErrorText, Skeleton } from '../ui';

const t = uz.finance;

export function StudentFinanceTab({ student, onPay, onReceipt }: { student: StudentRow; onPay: () => void; onReceipt: (paymentId: string) => void }) {
  const id = student.id;
  const { user } = useAuth();
  const money = adminCan(user, 'FINANCE');
  const cashier = adminCan(user, 'PAYMENTS', 'FINANCE');
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const q = useQuery({ queryKey: ['/admin/finance/students', id], queryFn: () => api.get<StudentFinance>(`/admin/finance/students/${id}`) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['/admin/finance/students', id] });

  async function voidExcused(excusedId: string) {
    const reason = await promptDialog({ title: t.voidReason, required: true, tone: 'danger', confirmLabel: uz.common.yes });
    if (!reason) return;
    await api.post(`/admin/finance/excused/${excusedId}/void`, { reason }).catch(toast.error);
    refresh();
  }

  return (
    <>
      {q.isLoading && <Skeleton kind="stats" />}
      <ErrorText>{q.error?.message}</ErrorText>
      {q.data && (
        <StudentFinanceView
          data={q.data}
          onVoidExcused={money ? voidExcused : undefined}
          paymentAction={(p) => cashier && <ReceiptButton onClick={() => onReceipt(p.id)} />}
          excusedActions={
            money && (
              <Button size="sm" onClick={() => setAdding(true)}>
                <CalendarX className="size-4" aria-hidden />
                {t.newExcused}
              </Button>
            )
          }
          actions={
            <>
              {cashier && (
                <Button size="sm" keepLabel onClick={onPay}>
                  <Banknote className="size-4" aria-hidden />
                  {t.newPayment}
                </Button>
              )}
            </>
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
              options: student.studentGroups.map((g) => ({ value: g.group.id, label: g.group.name })),
            },
            { name: 'date', label: t.excusedDate, type: 'date' },
            { name: 'reason', label: t.excusedReason },
          ]}
          initial={{ groupId: student.studentGroups[0]?.group.id ?? '' }}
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
