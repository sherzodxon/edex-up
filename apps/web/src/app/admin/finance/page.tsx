'use client';

import { useQuery } from '@tanstack/react-query';
import { Banknote, GraduationCap, Receipt, TrendingDown, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import {
  currentMonth,
  EXPENSE_CATEGORIES,
  formatMonth,
  formatSum,
  ENABLED_PAYMENT_METHODS,
  uz,
  type FinanceSummary,
} from '@edex/shared';
import { Card, ErrorText, InfoRow, Input, PageHeader, Skeleton } from '@/components/ui';
import { StatCard } from '@/components/stat-card';
import { api } from '@/lib/api';

const t = uz.finance;
// Ikki seriya: tushum (brand yashil) va chiqim (ko'k). validate_palette.js: PASS (tritan 6.4 → legend + qiymatlar jadvali bilan).
const SERIES = [
  { key: 'income', label: t.income, color: '#429800' },
  { key: 'outflow', label: t.outflow, color: '#5b6fd6' },
] as const;

const ofIncome = (part: number, income: number) => (income > 0 ? uz.stat.ofIncome(Math.round((part / income) * 100)) : uz.stat.noIncome);

/** 6 oylik tushum va chiqim: guruhlangan ustunlar, bitta o'q, hover'da qiymat. */
function Trend({ data }: { data: FinanceSummary['trend'] }) {
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.outflow]));
  return (
    <Card className="lg:col-span-2">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{t.trend}</h3>
        <div className="flex items-center gap-4 text-xs text-ink-muted">
          {SERIES.map((s) => (
            <span key={s.key} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
          <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => setTable(!table)}>
            {table ? t.chartView : t.tableView}
          </button>
        </div>
      </div>
      {table ? (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-sand-500">
            <tr>
              <th className="py-1 font-medium">{t.month}</th>
              {SERIES.map((s) => (
                <th key={s.key} className="py-1 text-right font-medium">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-sand-100">
            {data.map((d) => (
              <tr key={d.month}>
                <td className="py-1.5">{formatMonth(d.month)}</td>
                {SERIES.map((s) => (
                  <td key={s.key} className="py-1.5 text-right">
                    {formatSum(d[s.key])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="flex h-48 items-end gap-3 border-b border-sand-200">
          {data.map((d) => (
            <div key={d.month} className="flex h-full flex-1 flex-col justify-end">
              <div className="flex h-full items-end justify-center gap-0.5">
                {SERIES.map((s) => (
                  <div
                    key={s.key}
                    title={`${formatMonth(d.month)} · ${s.label}: ${formatSum(d[s.key])}`}
                    className="w-full max-w-6 rounded-t transition-opacity hover:opacity-80"
                    style={{ height: `${(d[s.key] / max) * 100}%`, minHeight: d[s.key] ? 2 : 0, background: s.color }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {!table && (
        <div className="mt-1 flex gap-3 text-center text-[11px] text-sand-500">
          {data.map((d) => (
            <span key={d.month} className="flex-1">
              {formatMonth(d.month).split(' ')[0]}
            </span>
          ))}
        </div>
      )}
    </Card>
  );
}

export default function FinancePage() {
  const [month, setMonth] = useState(currentMonth());
  const q = useQuery({
    queryKey: ['/admin/finance/summary', month],
    queryFn: () => api.get<FinanceSummary>(`/admin/finance/summary?month=${month}`),
    enabled: !!month,
  });
  const d = q.data;

  return (
    <>
      <PageHeader
        title={uz.nav.finance}
        actions={<Input type="month" aria-label={t.month} className="w-44" value={month} onChange={(e) => setMonth(e.target.value)} />}
      />
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton kind="stats" />}
      {d && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard icon={Banknote} label={t.income} value={formatSum(d.income)} bars={d.trend.map((x) => x.income)} hint={<span className="max-sm:hidden">{uz.stat.lastMonths}</span>} />
            <StatCard icon={Receipt} label={t.expensesTotal} value={formatSum(d.expenses)} tone="amber" share={d.income ? d.expenses / d.income : 0} hint={ofIncome(d.expenses, d.income)} />
            <StatCard icon={GraduationCap} label={t.payoutsTotal} value={formatSum(d.payouts)} tone="indigo" share={d.income ? d.payouts / d.income : 0} hint={ofIncome(d.payouts, d.income)} />
            <StatCard
              hero
              icon={d.profit < 0 ? TrendingDown : TrendingUp}
              label={t.profit}
              value={formatSum(d.profit)}
              tone={d.profit < 0 ? 'alert' : 'brand'}
              bars={d.trend.map((x) => x.income - x.outflow)}
              hint={ofIncome(d.profit, d.income)}
            />
          </div>
          <div className="grid gap-3 lg:grid-cols-3">
            <Trend data={d.trend} />
            <Card>
              <InfoRow label={t.charged} value={formatSum(d.charged)} />
              <InfoRow label={t.totalDebt} value={<span className="text-alert-600">{formatSum(d.totalDebt)}</span>} />
              <InfoRow label={t.debtorsCount} value={String(d.debtorsCount)} />
              <h3 className="mt-4 mb-1 text-sm font-semibold">{t.byMethod}</h3>
              {ENABLED_PAYMENT_METHODS.map((m) => (
                <InfoRow key={m} label={uz.paymentMethod[m]} value={formatSum(d.byMethod[m] ?? 0)} />
              ))}
              <h3 className="mt-4 mb-1 text-sm font-semibold">{t.byCategory}</h3>
              {EXPENSE_CATEGORIES.map((c) => (
                <InfoRow key={c} label={uz.expenseCategory[c]} value={formatSum(d.byCategory[c])} />
              ))}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
