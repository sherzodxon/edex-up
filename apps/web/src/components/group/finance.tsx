'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgePercent, Banknote, Calculator, Pencil, PiggyBank, Plus, ReceiptText, TriangleAlert, Users, Wallet } from 'lucide-react';
import { useState } from 'react';
import {
  adminCan,
  chargeCreateSchema,
  currentMonth,
  formatDateTimeTashkent,
  formatMonth,
  formatSum,
  monthlySumsSchema,
  paymentCreateSchema,
  uz,
  type ChargeRow,
  type GroupDetail,
  type GroupFinance,
  type Paginated,
  type PaymentRow,
} from '@edex/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Balance, methodOptions, StudentLink } from '@/lib/finance';
import { fullName } from '@/lib/options';
import { EntityForm } from '../entity-form';
import { confirmDialog, promptDialog, toast } from '../feedback';
import { Pagination } from '../pagination';
import { ReceiptButton, ReceiptModal } from '../receipt-modal';
import { Section } from '../report-parts';
import { StatCard } from '../stat-card';
import { Badge, Button, cx, EmptyState, ErrorText, Field, Input, Modal, MoneyInput, Skeleton } from '../ui';
import { memberStatusTone } from './members';
import { TermsModal } from './terms-modal';

const t = uz.groupFinance;
const f = uz.finance;
const KEY = '/admin/finance/groups';
type Row = GroupFinance['rows'][number];
type Dialog = { kind: 'pay' | 'extra' | 'terms'; row: Row } | { kind: 'sums' };

/** Guruhning butun moliyasi bitta joyda: jami, har o'quvchi, to'lov olish, oylikni hisoblash va o'zgartirish, yozuvlar tarixi. */
export function GroupFinanceTab({ group: g, onChanged }: { group: GroupDetail; onChanged: () => void }) {
  const { user } = useAuth();
  const money = adminCan(user, 'FINANCE');
  const qc = useQueryClient();
  const [month, setMonth] = useState(currentMonth());
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const q = useQuery({ queryKey: [KEY, g.id, month], queryFn: () => api.get<GroupFinance>(`${KEY}/${g.id}?month=${month}`), placeholderData: keepPreviousData });
  const refresh = () => {
    for (const key of ['/admin/finance/payments', '/admin/finance/charges']) void qc.invalidateQueries({ queryKey: [key] });
    onChanged();
  };
  const close = () => setDialog(null);
  const done = () => {
    close();
    refresh();
  };
  const generate = useMutation({
    mutationFn: () => api.post<{ created: number; skipped: number }>('/admin/finance/charges/generate', { month, groupId: g.id }),
    onSuccess: (r) => {
      toast.success(f.generated(r.created, r.skipped));
      refresh();
    },
    onError: toast.error,
  });
  const d = q.data;
  const sums = d?.rows.filter((r) => r.activatedAt && r.activatedAt.slice(0, 7) <= month && (r.current || r.monthly !== null)) ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input type="month" aria-label={f.month} className="w-44" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        <div className="ml-auto flex gap-2">
          {money && (
            <Button variant="secondary" onClick={() => (sums.length ? setDialog({ kind: 'sums' }) : toast.info(t.noMembers))}>
              <Pencil className="size-4" aria-hidden />
              {t.editSums}
            </Button>
          )}
          <Button
            variant="secondary"
            disabled={generate.isPending}
            onClick={async () => {
              if (await confirmDialog({ message: t.generateConfirm(g.name, formatMonth(month)) })) generate.mutate();
            }}
          >
            <Calculator className="size-4" aria-hidden />
            {f.generate}
          </Button>
        </div>
      </div>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton kind="stats" />}
      {d && (
        <div className={cx('space-y-4 transition-opacity', q.isPlaceholderData && 'opacity-50')}>
          <div className={cx('grid grid-cols-1 gap-3 sm:grid-cols-2', d.teacherShare !== null ? 'xl:grid-cols-4' : 'xl:grid-cols-3')}>
            <StatCard icon={ReceiptText} label={f.charged} value={<Sum v={d.charged} />} tone="indigo" hint={formatMonth(month)} />
            <StatCard icon={Banknote} label={f.income} value={<Sum v={d.paid} />} share={d.charged > 0 ? d.paid / d.charged : null} />
            <StatCard icon={TriangleAlert} label={f.debt} value={<Sum v={d.debt} />} tone={d.debt ? 'alert' : 'brand'} hint={t.debtors(d.debtors)} />
            {d.teacherShare !== null && <StatCard icon={PiggyBank} label={t.left} value={<Sum v={d.paid - d.teacherShare} />} tone="amber" hint={`${t.shareLabel}: ${formatSum(d.teacherShare)}`} />}
          </div>
          <Section title={t.students} hint={t.hint}>
            {!d.rows.length && <EmptyState bare small icon={Users} text={uz.common.empty} />}
            <ul className="divide-y divide-sand-100 text-sm">
              {d.rows.map((r) => (
                <li key={r.student.id} className="grid grid-cols-1 items-center gap-x-4 gap-y-2 py-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)_auto]">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <StudentLink id={r.student.id} name={fullName(r.student)} />
                    {r.current ? <Badge tone={memberStatusTone[r.status]}>{uz.memberStatus[r.status]}</Badge> : <Badge>{t.leftGroup}</Badge>}
                    {r.discountPercent >= 100 ? <Badge tone="green">{uz.terms.badgeExempt}</Badge> : r.discountPercent > 0 && <Badge tone="brand">−{r.discountPercent}%</Badge>}
                  </div>
                  <dl className="grid grid-cols-3 gap-2">
                    <Cell label={f.charged}>{r.monthly === null && !r.charged ? <span className="text-xs text-ink-muted">{t.notCharged}</span> : formatSum(r.charged)}</Cell>
                    <Cell label={f.paid}>{formatSum(r.paid)}</Cell>
                    <Cell label={t.balance}><Balance value={r.balance} /></Cell>
                  </dl>
                  <div className="flex justify-end gap-2">
                    {money && r.current && (
                      <Button size="sm" variant="secondary" className="px-2" title={uz.terms.button} aria-label={uz.terms.button} onClick={() => setDialog({ kind: 'terms', row: r })}>
                        <BadgePercent className="size-4" aria-hidden />
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" className="px-2" title={t.extra} aria-label={t.extra} onClick={() => setDialog({ kind: 'extra', row: r })}>
                      <Plus className="size-4" aria-hidden />
                    </Button>
                    <Button size="sm" keepLabel onClick={() => setDialog({ kind: 'pay', row: r })}>
                      <Banknote className="size-4" aria-hidden />
                      {t.pay}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      )}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Ledger<PaymentRow>
          title={f.paymentsList}
          url="/admin/finance/payments"
          groupId={g.id}
          month={month}
          canVoid={money}
          onChanged={refresh}
          name={(p) => p.studentName}
          meta={(p) => [formatDateTimeTashkent(p.paidAt), uz.paymentMethod[p.method], p.note]}
          action={(p) => <ReceiptButton onClick={() => setReceipt(p.id)} />}
        />
        <Ledger<ChargeRow>
          title={f.chargesList}
          url="/admin/finance/charges"
          groupId={g.id}
          month={month}
          canVoid={money}
          onChanged={refresh}
          name={(c) => fullName(c.student)}
          meta={(c) => [formatMonth(c.month), c.discountPercent > 0 && `−${c.discountPercent}%`, c.note]}
        />
      </div>

      {dialog?.kind === 'terms' && <TermsModal groupId={g.id} member={dialog.row} onClose={close} onDone={done} />}
      {dialog?.kind === 'sums' && <SumsModal groupId={g.id} month={month} rows={sums} onClose={close} onDone={done} />}
      {dialog?.kind === 'pay' && (
        <EntityForm
          title={`${f.newPayment}: ${fullName(dialog.row.student)}`}
          fields={[
            { name: 'amount', label: f.amount, type: 'money', hint: dialog.row.balance < 0 ? `${f.debt}: ${formatSum(-dialog.row.balance)}` : undefined },
            { name: 'method', label: f.method, type: 'select', options: methodOptions },
            { name: 'paidAt', label: f.paidAt, type: 'datetime-local', hint: f.nowHint },
            { name: 'note', label: f.note },
          ]}
          initial={{ method: 'CASH', amount: dialog.row.balance < 0 ? String(-dialog.row.balance) : '' }}
          schema={paymentCreateSchema.omit({ studentId: true, groupId: true })}
          onClose={close}
          onSubmit={async (data) => {
            const p = await api.post<PaymentRow>('/admin/finance/payments', { ...(data as object), studentId: dialog.row.student.id, groupId: g.id });
            toast.success(uz.studentPage.paid);
            done();
            setReceipt(p.id);
          }}
        />
      )}
      {dialog?.kind === 'extra' && (
        <EntityForm
          title={`${t.extra}: ${fullName(dialog.row.student)}`}
          fields={[
            { name: 'month', label: f.month, type: 'month' },
            { name: 'amount', label: f.amount, type: 'money' },
            { name: 'note', label: f.note },
          ]}
          initial={{ month }}
          schema={chargeCreateSchema.omit({ studentId: true, groupId: true })}
          onClose={close}
          onSubmit={async (data) => {
            await api.post('/admin/finance/charges', { ...(data as object), studentId: dialog.row.student.id, groupId: g.id });
            toast.success(uz.common.saved);
            done();
          }}
        />
      )}
      {receipt && <ReceiptModal paymentId={receipt} onClose={() => setReceipt(null)} />}
    </div>
  );
}

/** Karta torligida summa ikki qatorga bo'linmasin */
const Sum = ({ v }: { v: number }) => <span className="text-lg whitespace-nowrap 2xl:text-2xl">{formatSum(v)}</span>;

const Cell = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="min-w-0 lg:text-right">
    <dt className="text-xs text-ink-muted">{label}</dt>
    <dd className="tabular-nums max-sm:text-[13px]">{children}</dd>
  </div>
);

const PAGE = 10;

/** Shu guruhning oylik yozuvlari (to'lov yoki hisob); bekor qilinganlari chizilgan holda, sababi bilan qoladi. */
function Ledger<T extends { id: string; amount: number; voidedAt: string | null; voidReason: string | null }>({
  title,
  url,
  groupId,
  month,
  canVoid,
  onChanged,
  name,
  meta,
  action,
}: {
  title: string;
  url: string;
  groupId: string;
  month: string;
  canVoid: boolean;
  onChanged: () => void;
  name: (row: T) => string;
  meta: (row: T) => (string | false | null)[];
  action?: (row: T) => React.ReactNode;
}) {
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: [url, groupId, month, page],
    queryFn: () => api.get<Paginated<T>>(`${url}?groupId=${groupId}&month=${month}&page=${page}&pageSize=${PAGE}`),
    placeholderData: keepPreviousData,
  });
  async function cancel(id: string) {
    const reason = await promptDialog({ title: f.voidReason, required: true, tone: 'danger', confirmLabel: f.void });
    if (!reason) return;
    await api.post(`${url}/${id}/void`, { reason }).then(onChanged, toast.error);
  }
  return (
    <Section title={title} hint={formatMonth(month)}>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton kind="rows" />}
      {q.data?.total === 0 && <EmptyState bare small icon={Wallet} text={uz.common.empty} />}
      <ul className="divide-y divide-sand-100 text-sm">
        {q.data?.items.map((x) => (
          <li key={x.id} className="flex items-center justify-between gap-3 py-2.5">
            <div className={cx('min-w-0', x.voidedAt && 'text-ink-muted')}>
              <div className={cx('font-medium', x.voidedAt && 'line-through')}>{name(x)}</div>
              <div className="text-xs break-words text-ink-muted">{(x.voidedAt ? [f.voided, x.voidReason] : meta(x)).filter(Boolean).join(' · ')}</div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <b className={cx('whitespace-nowrap tabular-nums', x.voidedAt && 'font-normal text-ink-muted line-through')}>{formatSum(x.amount)}</b>
              {!x.voidedAt && action?.(x)}
              {!x.voidedAt && canVoid && (
                <button type="button" className="text-xs font-medium text-alert-600 hover:underline" onClick={() => cancel(x.id)}>
                  {f.void}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {q.data && <Pagination page={page} pageSize={PAGE} total={q.data.total} onPage={setPage} />}
    </Section>
  );
}

/** Oylik summalarini birdaniga o'zgartirish: hammaga bir xil yoki har biriga alohida */
function SumsModal({ groupId, month, rows, onClose, onDone }: { groupId: string; month: string; rows: Row[]; onClose: () => void; onDone: () => void }) {
  const [sums, setSums] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((r) => [r.student.id, r.monthly === null ? '' : String(r.monthly)])));
  const [all, setAll] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const save = useMutation({
    mutationFn: (d: object) => api.put(`${KEY}/${groupId}/monthly`, d),
    onSuccess: () => {
      toast.success(uz.common.saved);
      onDone();
    },
    onError: toast.error,
  });
  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    const items = rows.filter((r) => sums[r.student.id] !== '' && Number(sums[r.student.id]) !== r.monthly).map((r) => ({ studentId: r.student.id, amount: Number(sums[r.student.id]) }));
    if (!items.length) return void toast.info(t.noChange);
    const p = monthlySumsSchema.safeParse({ month, reason, items });
    if (p.success) save.mutate(p.data);
    else setError(p.error.issues[0].message);
  }
  return (
    <Modal title={`${t.editSums}: ${formatMonth(month)}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-ink-muted">{t.editHint}</p>
        <div className="flex items-end gap-2">
          <Field label={t.sameForAll}>
            <MoneyInput value={all} onValue={setAll} />
          </Field>
          <Button type="button" variant="secondary" keepLabel disabled={!all} onClick={() => setSums(Object.fromEntries(rows.map((r) => [r.student.id, all])))}>
            {t.apply}
          </Button>
        </div>
        <ul className="divide-y divide-sand-100">
          {rows.map((r) => (
            <li key={r.student.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="min-w-0 break-words">{fullName(r.student)}</span>
              <div className="w-40 shrink-0">
                <MoneyInput aria-label={`${t.monthly}: ${fullName(r.student)}`} value={sums[r.student.id]} onValue={(v) => setSums((s) => ({ ...s, [r.student.id]: v }))} />
              </div>
            </li>
          ))}
        </ul>
        <Field label={t.reason} error={error}>
          <Input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>{uz.common.cancel}</Button>
          <Button type="submit" disabled={save.isPending}>{uz.common.save}</Button>
        </div>
      </form>
    </Modal>
  );
}
