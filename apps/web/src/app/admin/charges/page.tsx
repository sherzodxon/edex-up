'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Calculator } from 'lucide-react';
import { useState } from 'react';
import { adminCan, currentMonth, formatMonth, formatSum, uz, type ChargeRow } from '@edex/shared';
import { CrudPage } from '@/components/crud-page';
import { Badge, Button, Input } from '@/components/ui';
import { api } from '@/lib/api';
import { chargeFormSchema, StudentLink, SumLine, useMembershipOptions } from '@/lib/finance';
import { useAuth } from '@/lib/auth';
import { fullName } from '@/lib/options';
import { confirmDialog, toast } from '@/components/feedback';

const t = uz.finance;
const ENDPOINT = '/admin/finance/charges';

/** Oyni hisoblash: takror bosilsa mavjudlari qayta yozilmaydi. */
function GenerateButton() {
  const qc = useQueryClient();
  const [month, setMonth] = useState(currentMonth());
  const [busy, setBusy] = useState(false);
  async function run() {
    if (!(await confirmDialog({ message: t.generateConfirm(formatMonth(month)) }))) return;
    setBusy(true);
    try {
      const r = await api.post<{ created: number; skipped: number }>(`${ENDPOINT}/generate`, { month });
      toast.success(t.generated(r.created, r.skipped));
      qc.invalidateQueries({ queryKey: [ENDPOINT] });
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex gap-2">
      <Input type="month" aria-label={t.month} className="w-40" value={month} onChange={(e) => setMonth(e.target.value)} />
      <Button variant="secondary" onClick={run} disabled={busy || !month}>
        <Calculator className="size-4" aria-hidden />
        {t.generate}
      </Button>
    </div>
  );
}

export default function ChargesPage() {
  const { user } = useAuth();
  const memberships = useMembershipOptions();
  return (
    <CrudPage<ChargeRow>
      ledger
      canVoid={adminCan(user, 'FINANCE')}
      title={uz.nav.charges}
      createLabel={t.newCharge}
      endpoint={ENDPOINT}
      headerActions={<GenerateButton />}
      initialFilters={{ month: currentMonth() }}
      filters={[{ name: 'month', label: t.month, type: 'month' }]}
      showSum={(sum) => <SumLine sum={sum} />}
      fields={[
        { name: 'membership', label: `${t.student} — ${t.group}`, type: 'select', options: memberships },
        { name: 'month', label: t.month, type: 'month' },
        { name: 'amount', label: t.amount, type: 'money' },
        { name: 'note', label: t.note },
      ]}
      defaults={{ month: currentMonth() }}
      createSchema={chargeFormSchema}
      columns={[
        { label: t.month, render: (c) => formatMonth(c.month), className: 'whitespace-nowrap' },
        { label: t.student, render: (c) => <StudentLink id={c.studentId} name={fullName(c.student)} /> },
        { label: t.group, render: (c) => c.groupName },
        {
          label: t.amount,
          className: 'whitespace-nowrap',
          render: (c) => (
            <span className="flex items-center gap-1.5">
              <b>{formatSum(c.amount)}</b>
              {c.discountPercent > 0 && <Badge tone="brand">−{c.discountPercent}%</Badge>}
            </span>
          ),
        },
        { label: t.note, render: (c) => c.voidReason ?? c.note ?? '' },
      ]}
    />
  );
}
