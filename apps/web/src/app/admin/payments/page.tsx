'use client';

import { currentMonth, formatDateTimeTashkent, formatSum, uz, type PaymentRow } from '@edex/shared';
import { CrudPage } from '@/components/crud-page';
import { paymentFormSchema, StudentLink, SumLine, useMembershipOptions } from '@/lib/finance';

const t = uz.finance;

export default function PaymentsPage() {
  const memberships = useMembershipOptions();
  return (
    <CrudPage<PaymentRow>
      ledger
      title={uz.nav.payments}
      createLabel={t.newPayment}
      endpoint="/admin/finance/payments"
      initialFilters={{ month: currentMonth() }}
      // Hozircha faqat naqd: to'lov turi tanlanmaydi (server CASH qo'yadi)
      filters={[{ name: 'month', label: t.month, type: 'month' }]}
      showSum={(sum) => <SumLine sum={sum} />}
      fields={[
        { name: 'membership', label: `${t.student} — ${t.group}`, type: 'select', options: memberships },
        { name: 'amount', label: t.amount, type: 'number' },
        { name: 'paidAt', label: t.paidAt, type: 'datetime-local', hint: t.nowHint },
        { name: 'note', label: t.note },
      ]}
      createSchema={paymentFormSchema}
      columns={[
        { label: t.paidAt, render: (p) => formatDateTimeTashkent(p.paidAt), className: 'whitespace-nowrap' },
        { label: t.student, render: (p) => <StudentLink id={p.studentId} name={p.studentName} /> },
        { label: t.group, render: (p) => p.groupName },
        { label: t.amount, render: (p) => <b>{formatSum(p.amount)}</b>, className: 'whitespace-nowrap' },
        { label: t.note, render: (p) => p.voidReason ?? p.note ?? '' },
      ]}
    />
  );
}
