'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { adjustmentCreateSchema, currentMonth, formatSum, payoutCreateSchema, uz, type SalaryRow } from '@edex/shared';
import { EntityForm } from '@/components/entity-form';
import { SalaryCard } from '@/components/finance-views';
import { Button, ErrorText, Input, PageHeader, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { methodOptions } from '@/lib/finance';
import { fullName } from '@/lib/options';
import { promptDialog, toast } from '@/components/feedback';

const t = uz.finance;

export default function SalariesPage() {
  const qc = useQueryClient();
  const [month, setMonth] = useState(currentMonth());
  const [paying, setPaying] = useState<SalaryRow | null>(null);
  const [adjusting, setAdjusting] = useState<SalaryRow | null>(null);
  const q = useQuery({
    queryKey: ['/admin/finance/salaries', month],
    queryFn: () => api.get<SalaryRow[]>(`/admin/finance/salaries?month=${month}`),
    enabled: !!month,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['/admin/finance/salaries'] });

  async function voidAdjustment(id: string) {
    const reason = await promptDialog({ title: t.voidReason, required: true, tone: 'danger', confirmLabel: uz.common.yes });
    if (!reason) return;
    await api.post(`/admin/finance/adjustments/${id}/void`, { reason }).catch(toast.error);
    refresh();
  }

  async function voidPayout(id: string) {
    const reason = await promptDialog({ title: t.voidReason, required: true, tone: 'danger', confirmLabel: uz.common.yes });
    if (!reason) return;
    await api.post(`/admin/finance/payouts/${id}/void`, { reason }).catch(toast.error);
    refresh();
  }

  return (
    <>
      <PageHeader
        title={uz.nav.salaries}
        actions={<Input type="month" aria-label={t.month} className="w-44" value={month} onChange={(e) => setMonth(e.target.value)} />}
      />
      <p className="mb-4 text-sm text-ink-muted">{t.salaryNote}</p>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton />}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {q.data?.map((row) => (
          <SalaryCard
            key={row.teacher.id}
            row={row}
            onVoidAdjustment={voidAdjustment}
            actions={
              <>
                <Button size="sm" onClick={() => setPaying(row)}>
                  <Banknote className="size-4" aria-hidden />
                  {t.newPayout}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setAdjusting(row)}>
                  <SlidersHorizontal className="size-4" aria-hidden />
                  {uz.salary.newAdjustment}
                </Button>
                {row.payouts
                  .filter((p) => !p.voidedAt)
                  .map((p) => (
                    <Button key={p.id} size="sm" variant="ghost" onClick={() => voidPayout(p.id)}>
                      {t.void}: {formatSum(p.amount)}
                    </Button>
                  ))}
              </>
            }
          />
        ))}
      </div>

      {adjusting && (
        <EntityForm
          title={`${uz.salary.newAdjustment}: ${fullName(adjusting.teacher)}`}
          fields={[
            {
              name: 'kind',
              label: uz.salary.kind,
              type: 'select',
              options: [
                { value: 'BONUS', label: uz.salary.kindLabel.BONUS },
                { value: 'FINE', label: uz.salary.kindLabel.FINE },
              ],
            },
            { name: 'amount', label: t.amount, type: 'money' },
            { name: 'reason', label: uz.salary.reason },
          ]}
          initial={{ kind: 'BONUS' }}
          schema={adjustmentCreateSchema.omit({ teacherId: true, month: true })}
          onSubmit={async (data) => {
            await api.post('/admin/finance/adjustments', { ...(data as object), teacherId: adjusting.teacher.id, month });
            setAdjusting(null);
            refresh();
          }}
          onClose={() => setAdjusting(null)}
        />
      )}
      {paying && (
        <EntityForm
          title={`${t.newPayout}: ${fullName(paying.teacher)}`}
          fields={[
            { name: 'amount', label: t.amount, type: 'money' },
            { name: 'method', label: t.method, type: 'select', options: methodOptions },
            { name: 'note', label: t.note },
          ]}
          initial={{ method: 'CASH', amount: paying.remaining > 0 ? String(paying.remaining) : '' }}
          schema={payoutCreateSchema.omit({ teacherId: true, month: true })}
          onSubmit={async (data) => {
            await api.post('/admin/finance/payouts', { ...(data as object), teacherId: paying.teacher.id, month });
            setPaying(null);
            refresh();
          }}
          onClose={() => setPaying(null)}
        />
      )}
    </>
  );
}
