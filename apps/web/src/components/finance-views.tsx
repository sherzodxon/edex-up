'use client';

import { Banknote, ReceiptText, Wallet } from 'lucide-react';

import { formatDateOnly, formatDateTimeTashkent, formatMonth, formatPhone, formatSum, uz, type PaymentRow, type SalaryRow, type StudentFinance } from '@edex/shared';
import { Balance } from '@/lib/finance';
import { fullName } from '@/lib/options';
import { StatCard } from './stat-card';
import { Badge, Card, cx, EmptyState, InfoRow } from './ui';

const t = uz.finance;

/** O'quvchi moliyasi: admin va o'quvchining o'zi uchun bir xil ko'rinish. */
export function StudentFinanceView({
  data,
  actions,
  excusedActions,
  onVoidExcused,
  paymentAction,
}: {
  data: StudentFinance;
  /** Admin: to'lov tugmasi. Berilsa ism kartasi chiqmaydi — u sahifa tepasida bor */
  actions?: React.ReactNode;
  /** Admin: "Sababli dars qo'shish" tugmasi */
  excusedActions?: React.ReactNode;
  onVoidExcused?: (id: string) => void;
  /** Admin: to'lov qatoridagi tugma (chek) */
  paymentAction?: (p: PaymentRow) => React.ReactNode;
}) {
  const paidShare = data.charged > 0 ? data.paid / data.charged : null;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="grid grid-cols-2 gap-3 lg:col-span-3 lg:grid-cols-3">
        <StatCard
          hero
          className="max-lg:col-span-2"
          icon={Wallet}
          label={t.balance}
          value={formatSum(data.balance)}
          tone={data.balance < 0 ? 'alert' : 'brand'}
          hint={data.balance < 0 ? uz.stat.debt : uz.stat.noDebt}
        />
        <StatCard icon={ReceiptText} label={t.charged} value={formatSum(data.charged)} tone="indigo" />
        <StatCard icon={Banknote} label={t.paid} value={formatSum(data.paid)} share={paidShare} hint={paidShare !== null && uz.stat.paidShare(Math.round(paidShare * 100))} />
      </div>
      {!actions && (
        <Card>
          <h2 className="mb-2 text-lg font-semibold">{fullName(data.student)}</h2>
          <InfoRow label={uz.fields.phone} value={formatPhone(data.student.phone)} />
        </Card>
      )}

      <Card className={actions ? 'lg:col-span-3' : 'lg:col-span-2'}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{t.paymentsList}</h3>
          {actions}
        </div>
        {data.payments.length === 0 && <EmptyState bare small icon={Banknote} text={uz.common.empty} />}
        <ul className="divide-y divide-sand-100 text-sm">
          {data.payments.map((p) => (
            <li key={p.id} className={cx('flex items-center justify-between gap-3 py-2', p.voidedAt && 'text-sand-400 line-through')}>
              <span>
                {formatDateTimeTashkent(p.paidAt)} · {p.groupName} · {uz.paymentMethod[p.method]}
              </span>
              <span className="flex shrink-0 items-center gap-3">
                <b>{formatSum(p.amount)}</b>
                {!p.voidedAt && paymentAction?.(p)}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="lg:col-span-3">
        <h3 className="mb-2 font-semibold">{t.chargesList}</h3>
        {data.charges.length === 0 && <EmptyState bare small icon={ReceiptText} text={uz.common.empty} />}
        <ul className="divide-y divide-sand-100 text-sm">
          {data.charges.map((c) => (
            <li key={c.id} className={cx('flex justify-between gap-3 py-2', c.voidedAt && 'text-sand-400 line-through')}>
              <span className="flex items-center gap-1.5">
                {formatMonth(c.month)} · {c.groupName}
                {c.discountPercent > 0 && <Badge tone="brand">−{c.discountPercent}%</Badge>}
                {c.note && <span className="text-xs text-ink-muted">{c.note}</span>}
              </span>
              <b className={cx(c.amount < 0 && 'text-brand-700')}>{formatSum(c.amount)}</b>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="lg:col-span-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{t.excused}</h3>
          {excusedActions}
        </div>
        <p className="mb-2 text-xs text-ink-muted">{t.excusedHint}</p>
        {data.excused.length === 0 && <p className="text-sm text-sand-500">{t.noExcused}</p>}
        <ul className="divide-y divide-sand-100 text-sm">
          {data.excused.map((e) => (
            <li key={e.id} className={cx('flex flex-wrap items-center justify-between gap-2 py-2', e.voidedAt && 'text-sand-400 line-through')}>
              <span>
                {formatDateOnly(e.date)} · {e.group?.name ?? uz.common.none} · {e.reason}
              </span>
              <span className="flex items-center gap-2">
                {e.creditCharge && !e.creditCharge.voidedAt && <b className="text-brand-700">{formatSum(e.creditCharge.amount)}</b>}
                {onVoidExcused && !e.voidedAt && (
                  <button type="button" className="text-xs font-medium text-alert-600 hover:underline" onClick={() => onVoidExcused(e.id)}>
                    {t.void}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/** Ustoz oyligi kartasi. */
export function SalaryCard({
  row,
  actions,
  onVoidAdjustment,
}: {
  row: SalaryRow;
  actions?: React.ReactNode;
  onVoidAdjustment?: (id: string) => void;
}) {
  return (
    <Card>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="font-semibold">{fullName(row.teacher)}</h3>
        <Badge tone="brand">{row.percent}%</Badge>
      </div>
      <StatCard
        className="mb-3"
        icon={Wallet}
        label={t.total}
        value={formatSum(row.total)}
        share={row.total > 0 ? row.paid / row.total : null}
        hint={uz.stat.paidOut(formatSum(row.paid))}
      />
      <InfoRow label={t.fromPayments} value={formatSum(row.fromPayments)} />
      <InfoRow label={t.accrued} value={formatSum(row.accrued)} />
      <InfoRow label={uz.salary.bonuses} value={<span className="text-brand-700">+{formatSum(row.bonuses)}</span>} />
      <InfoRow label={uz.salary.fines} value={<span className="text-alert-600">−{formatSum(row.fines)}</span>} />
      <InfoRow label={t.remaining} value={<Balance value={row.remaining} />} />
      {row.payouts.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-ink-muted">
          {row.payouts.map((p) => (
            <li key={p.id} className={cx('flex justify-between gap-2', p.voidedAt && 'line-through opacity-60')}>
              <span>
                {`${formatDateTimeTashkent(p.paidAt)} · ${uz.paymentMethod[p.method]}`}
                {p.note && ` · ${p.note}`}
              </span>
              <span>{formatSum(p.amount)}</span>
            </li>
          ))}
        </ul>
      )}
      {row.adjustments.length > 0 && (
        <ul className="mt-2 space-y-1 border-t border-sand-100 pt-2 text-xs text-ink-muted">
          {row.adjustments.map((a) => (
            <li key={a.id} className={cx('flex items-center justify-between gap-2', a.voidedAt && 'line-through opacity-60')}>
              <span>
                {uz.salary.kindLabel[a.kind]}: {a.reason}
              </span>
              <span className="flex items-center gap-2">
                <span className={a.kind === 'BONUS' ? 'text-brand-700' : 'text-alert-600'}>
                  {a.kind === 'BONUS' ? '+' : '−'}
                  {formatSum(a.amount)}
                </span>
                {onVoidAdjustment && !a.voidedAt && (
                  <button type="button" className="font-medium text-alert-600 hover:underline" onClick={() => onVoidAdjustment(a.id)}>
                    {t.void}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
    </Card>
  );
}
