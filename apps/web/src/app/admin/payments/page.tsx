'use client';

import { adminCan, currentMonth, formatDateTimeTashkent, formatSum, uz, type PaymentRow } from '@edex/shared';
import { useState } from 'react';
import { CrudPage } from '@/components/crud-page';
import { ReceiptButton, ReceiptModal } from '@/components/receipt-modal';
import { methodOptions, paymentFormSchema, StudentLink, SumLine, useMembershipOptions } from '@/lib/finance';
import { useAuth } from '@/lib/auth';

const t = uz.finance;

export default function PaymentsPage() {
  const { user } = useAuth();
  const memberships = useMembershipOptions();
  const [receipt, setReceipt] = useState<string | null>(null);
  return (
    <>
      <CrudPage<PaymentRow>
        ledger
        canVoid={adminCan(user, 'FINANCE')}
        title={uz.nav.payments}
        createLabel={t.newPayment}
        endpoint="/admin/finance/payments"
        initialFilters={{ month: currentMonth() }}
        filters={[
          { name: 'month', label: t.month, type: 'month' },
          { name: 'method', label: t.method, options: methodOptions },
        ]}
        defaults={{ method: 'CASH' }}
        showSum={(sum) => <SumLine sum={sum} />}
        fields={[
          { name: 'membership', label: `${t.student} — ${t.group}`, type: 'select', options: memberships },
          { name: 'amount', label: t.amount, type: 'money' },
          { name: 'method', label: t.method, type: 'select', options: methodOptions },
          { name: 'paidAt', label: t.paidAt, type: 'datetime-local', hint: t.nowHint },
          { name: 'note', label: t.note },
        ]}
        createSchema={paymentFormSchema}
        columns={[
          { label: t.paidAt, render: (p) => formatDateTimeTashkent(p.paidAt), className: 'whitespace-nowrap' },
          { label: t.student, render: (p) => <StudentLink id={p.studentId} name={p.studentName} /> },
          { label: t.group, render: (p) => p.groupName },
          { label: t.amount, render: (p) => <b>{formatSum(p.amount)}</b>, className: 'whitespace-nowrap' },
          { label: t.method, render: (p) => uz.paymentMethod[p.method] },
          { label: t.note, render: (p) => p.voidReason ?? p.note ?? '' },
        ]}
        rowActions={(p) => !p.voidedAt && <ReceiptButton onClick={() => setReceipt(p.id)} />}
        onCreated={(p) => setReceipt(p.id)}
      />
      {receipt && <ReceiptModal paymentId={receipt} onClose={() => setReceipt(null)} />}
    </>
  );
}
