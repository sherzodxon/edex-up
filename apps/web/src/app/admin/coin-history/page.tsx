'use client';

import { coinAdjustSchema, formatDateTimeTashkent, uz, type CoinTx, type StudentRow } from '@edex/shared';
import { CrudPage } from '@/components/crud-page';
import { fullName, useAll } from '@/lib/options';

const t = uz.coins;

export default function CoinHistoryPage() {
  const students = useAll<StudentRow>('/admin/students');
  const options = (students.data ?? []).map((s) => ({ value: s.id, label: fullName(s) }));
  return (
    <CrudPage<CoinTx & { student: { firstName: string; lastName: string } }>
      ledger
      title={t.transactions}
      createLabel={t.adjust}
      endpoint="/admin/coins/transactions"
      filters={[
        { name: 'studentId', label: t.student, options },
        { name: 'month', label: uz.finance.month, type: 'month' },
      ]}
      showSum={(sum) => (
        <p className="text-sm text-ink-muted">
          {uz.finance.total}: <b className="text-ink">{t.coin(sum)}</b>
        </p>
      )}
      fields={[
        { name: 'studentId', label: t.student, type: 'select', options },
        { name: 'amount', label: t.amount, type: 'number', hint: t.amountHint },
        { name: 'reason', label: t.reason },
      ]}
      createSchema={coinAdjustSchema}
      columns={[
        { label: uz.finance.spentAt, render: (x) => formatDateTimeTashkent(x.createdAt), className: 'whitespace-nowrap' },
        { label: t.student, render: (x) => fullName(x.student) },
        {
          label: t.amount,
          render: (x) => (
            <b className={x.amount < 0 ? 'text-alert-600' : 'text-brand-700'}>
              {x.amount > 0 ? '+' : ''}
              {x.amount}
            </b>
          ),
        },
        { label: uz.finance.category, render: (x) => uz.coinTxKind[x.kind] },
        { label: t.reason, render: (x) => x.voidReason ?? x.reason },
        { label: t.by, render: (x) => fullName(x.actor) },
      ]}
    />
  );
}
