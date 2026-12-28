'use client';

import { Download, Gavel, Gem, ShoppingBag } from 'lucide-react';
import { useEffect, useState } from 'react';
import { adminCan, COIN_TX_KINDS, coinAdjustSchema, currentMonth, formatDateTimeTashkent, toQuery, uz, type CoinTotals, type CoinTx, type GroupRef, type Paginated, type StudentRow } from '@edex/shared';
import { CoinRating } from '@/components/coin-rating';
import { CrudPage } from '@/components/crud-page';
import { toast } from '@/components/feedback';
import { StatCard } from '@/components/stat-card';
import { Button, Card, cx, PageHeader } from '@/components/ui';
import { downloadFile } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { enumOptions, fullName, useAll } from '@/lib/options';

const t = uz.coins;
const TABS = ['ledger', 'rating'] as const;
type Tab = (typeof TABS)[number];
type Row = CoinTx & { student: { firstName: string; lastName: string } };

const excel = (f: Record<string, string>) =>
  f.month || f.studentId ? downloadFile(`/admin/coins/export${toQuery(f)}`, `coin-${f.month || 'tarix'}.xlsx`).catch(toast.error) : toast.error(t.excelNeedsMonth);

const Amount = ({ n }: { n: number }) => (
  <b className={n < 0 ? 'text-alert-600' : 'text-brand-700'}>
    {n > 0 ? '+' : ''}
    {n}
  </b>
);

const TOTALS = [
  { key: 'given', icon: Gem, tone: 'brand' },
  { key: 'fined', icon: Gavel, tone: 'alert' },
  { key: 'spent', icon: ShoppingBag, tone: 'indigo' },
] as const;

/** Telefonda — bitta ixcham qator: ro'yxat pastga tushib ketmasin */
function Totals({ v }: { v: CoinTotals }) {
  return (
    <>
      <Card className="mb-4 grid grid-cols-3 gap-2 text-center sm:hidden">
        {TOTALS.map(({ key }) => (
          <div key={key}>
            <b className="font-mono text-xl">{v[key]}</b>
            <p className="text-xs text-ink-muted">{t.totals[key]}</p>
          </div>
        ))}
      </Card>
      <div className="mb-4 grid grid-cols-3 gap-3 max-sm:hidden">
        {TOTALS.map(({ key, icon, tone }) => (
          <StatCard key={key} icon={icon} tone={tone} label={t.totals[key]} value={v[key]} hint={t.totalsHint} />
        ))}
      </div>
    </>
  );
}

export default function CoinHistoryPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>('ledger');
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'rating') setTab('rating');
  }, []);
  const students = useAll<StudentRow>('/admin/students');
  const options = (students.data ?? []).map((s) => ({ value: s.id, label: fullName(s) }));
  const groupsAllowed = adminCan(user, 'STUDY', 'STUDENTS');
  const allGroups = useAll<GroupRef>('/admin/groups');
  const groups = (allGroups.data ?? []).map((g) => ({ value: g.id, label: g.name }));

  const tabs = (
    <div role="tablist" aria-label={t.transactions} className="mb-4 flex w-fit gap-1 rounded-xl bg-sand-100 p-1">
      {TABS.map((k) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={tab === k}
          onClick={() => {
            setTab(k);
            window.history.replaceState(null, '', `?tab=${k}`);
          }}
          className={cx('rounded-lg px-4 py-2 text-sm font-medium transition-colors', tab === k ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink')}
        >
          {t.tabs[k]}
        </button>
      ))}
    </div>
  );

  if (tab === 'rating')
    return (
      <>
        <PageHeader title={t.transactions} />
        {tabs}
        <CoinRating groups={groups} />
      </>
    );

  return (
    <CrudPage<Row>
      ledger
      title={t.transactions}
      createLabel={t.adjust}
      endpoint="/admin/coins/transactions"
      subheader={tabs}
      headerActions={(f) => (
        <Button variant="secondary" onClick={() => void excel(f)}>
          <Download className="size-4" aria-hidden />
          {t.excel}
        </Button>
      )}
      initialFilters={{ month: currentMonth() }}
      filters={[
        { name: 'month', label: uz.finance.month, type: 'month' },
        ...(groupsAllowed ? [{ name: 'groupId', label: uz.fields.group, options: groups }] : []),
        { name: 'studentId', label: t.student, options },
        { name: 'kind', label: uz.finance.category, options: enumOptions(COIN_TX_KINDS, uz.coinTxKind) },
        { name: 'sign', label: t.sign, options: enumOptions(['plus', 'minus'] as const, { plus: t.plus, minus: t.minus }) },
      ]}
      summary={(d) => <Totals v={(d as Paginated<Row> & { totals: CoinTotals }).totals} />}
      fields={[
        { name: 'studentId', label: t.student, type: 'select', options },
        { name: 'amount', label: t.amount, type: 'number', hint: t.amountHint },
        { name: 'reason', label: t.reason },
      ]}
      createSchema={coinAdjustSchema}
      columns={[
        { label: t.student, render: (x) => fullName(x.student) },
        {
          label: t.reason,
          // telefon ro'yxatida faqat birinchi ikki ustun ko'rinadi — miqdor ham shu yerda
          render: (x) => (
            <>
              <span className="mr-1.5 sm:hidden">
                <Amount n={x.amount} />
              </span>
              {x.voidReason ?? x.reason}
            </>
          ),
        },
        { label: t.amount, render: (x) => <Amount n={x.amount} /> },
        { label: uz.finance.category, render: (x) => uz.coinTxKind[x.kind] },
        { label: t.by, render: (x) => fullName(x.actor) },
        { label: uz.finance.spentAt, render: (x) => formatDateTimeTashkent(x.createdAt), className: 'whitespace-nowrap' },
      ]}
    />
  );
}
