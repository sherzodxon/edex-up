'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, Calculator, Diff, Undo2, Wallet } from 'lucide-react';
import { useState } from 'react';
import { cashCountSchema, cashMoveSchema, formatDateTimeTashkent, formatSum, PAYMENT_METHODS, todayTashkent, uz, type CashDay, type CashLine } from '@edex/shared';
import { promptDialog, toast } from '@/components/feedback';
import { Pagination, usePaged } from '@/components/pagination';
import { Section } from '@/components/report-parts';
import { StatCard } from '@/components/stat-card';
import { Button, Choice, cx, EmptyState, ErrorText, Field, InfoRow, Input, Modal, MoneyInput, PageHeader, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';

const t = uz.cash;
const KEY = '/admin/finance/cash';
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatSum(Math.abs(n))}`;
const diffText = (n: number) => (n === 0 ? t.matches : n > 0 ? t.extra(formatSum(n)) : t.missing(formatSum(-n)));
const diffTone = (n: number) => (n === 0 ? 'text-brand-700' : n > 0 ? 'text-amber-700' : 'text-alert-600');

/** Kassani sanash: farq yozish paytida ko'rinadi. */
function CountModal({ balance, onClose, onDone }: { balance: number; onClose: () => void; onDone: () => void }) {
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const diff = counted ? Number(counted) - balance : null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const d = cashCountSchema.safeParse({ counted: counted ? Number(counted) : undefined, expected: balance, note: note || undefined });
    if (!d.success) return setError(d.error.issues[0].message);
    setBusy(true);
    try {
      await api.post(`${KEY}/count`, d.data);
      toast.success(t.countSaved);
      onDone();
      onClose();
    } catch (err) {
      setError((err as Error).message);
      onDone(); // hisob o'zgargan bo'lsa yangi summa ko'rinsin
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={t.count} onClose={onClose}>
      <form onSubmit={save} className="grid gap-4" noValidate>
        <InfoRow label={t.expected} value={formatSum(balance)} />
        <Field label={t.counted}>
          <MoneyInput autoFocus value={counted} onValue={(v) => setCounted(v.replace('-', ''))} />
        </Field>
        {diff !== null && (
          <p role="status" className={cx('rounded-xl bg-sand-50 px-4 py-3 text-sm font-semibold ring-1 ring-sand-200', diffTone(diff))}>
            {diffText(diff)}
          </p>
        )}
        <Field label={uz.finance.note}>
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <p className="text-xs text-ink-muted">{t.countHint}</p>
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{uz.common.cancel}</Button>
          <Button type="submit" disabled={busy}>{uz.common.save}</Button>
        </div>
      </form>
    </Modal>
  );
}

function MoveModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [kind, setKind] = useState<'IN' | 'OUT'>('OUT');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    const d = cashMoveSchema.safeParse({ kind, amount: amount ? Number(amount) : undefined, note });
    if (!d.success) return setErrors(d.error.flatten().fieldErrors);
    setErrors({});
    setBusy(true);
    try {
      await api.post(KEY, d.data);
      toast.success(t.moveSaved);
      onDone();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={t.move} onClose={onClose}>
      <form onSubmit={save} className="grid gap-4" noValidate>
        <div role="radiogroup" aria-label={t.move} className="grid grid-cols-2 gap-2">
          {(['OUT', 'IN'] as const).map((k) => (
            <Choice key={k} selected={kind === k} onPick={() => setKind(k)}>
              {t.moveKind[k]}
            </Choice>
          ))}
        </div>
        <Field label={uz.finance.amount} error={errors.amount?.[0]}>
          <MoneyInput autoFocus value={amount} onValue={(v) => setAmount(v.replace('-', ''))} />
        </Field>
        <Field label={uz.finance.note} error={errors.note?.[0]}>
          <Input value={note} placeholder={t.notePlaceholder[kind]} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{uz.common.cancel}</Button>
          <Button type="submit" disabled={busy}>{uz.common.save}</Button>
        </div>
      </form>
    </Modal>
  );
}

const manual = (l: CashLine) => l.kind === 'IN' || l.kind === 'OUT' || l.kind === 'COUNT';

function Lines({ day, onChanged }: { day: CashDay; onChanged: () => void }) {
  const p = usePaged(day.lines, day.date);
  async function voidEntry(id: string) {
    const reason = await promptDialog({ title: uz.finance.voidReason, required: true, tone: 'danger', confirmLabel: uz.common.yes });
    if (!reason) return;
    await api.post(`${KEY}/${id}/void`, { reason }).catch(toast.error);
    onChanged();
  }
  if (!day.lines.length) return <EmptyState bare small icon={Wallet} text={t.empty} />;
  return (
    <>
      <ul className="divide-y divide-sand-100 text-sm">
        {p.rows.map((l) => {
          const Icon = l.kind === 'COUNT' ? Calculator : l.amount < 0 ? ArrowUpRight : ArrowDownLeft;
          return (
            <li key={l.id} className="flex items-center gap-3 py-3">
              <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl', l.kind === 'COUNT' ? 'bg-sand-100 text-ink-muted' : l.amount < 0 ? 'bg-alert-50 text-alert-600' : 'bg-brand-50 text-brand-700')}>
                <Icon className="size-4" aria-hidden />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-x-3 gap-y-0.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="font-medium">{l.title || t.kind[l.kind]}</div>
                  <div className="text-xs text-ink-muted">
                    {[formatDateTimeTashkent(l.at).slice(-5), l.title && t.kind[l.kind], l.counted !== null && formatSum(l.counted), l.note].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <b className={cx('shrink-0 whitespace-nowrap', l.kind === 'COUNT' ? diffTone(l.amount) : l.amount < 0 ? 'text-alert-600' : 'text-brand-700')}>
                  {l.kind === 'COUNT' && l.amount === 0 ? t.matches : signed(l.amount)}
                </b>
              </div>
              {manual(l) ? (
                <Button size="sm" variant="ghost" className="w-8 shrink-0 px-2" title={uz.finance.void} aria-label={uz.finance.void} onClick={() => void voidEntry(l.id)}>
                  <Undo2 className="size-4" aria-hidden />
                </Button>
              ) : (
                <span className="w-8 shrink-0 max-sm:hidden" aria-hidden />
              )}
            </li>
          );
        })}
      </ul>
      <Pagination {...p.pager} />
    </>
  );
}

/** Kassa: naqd pulning kunlik harakati, sanash va topshirish. */
export default function CashPage() {
  const qc = useQueryClient();
  const [date, setDate] = useState(todayTashkent());
  const [dialog, setDialog] = useState<'count' | 'move' | null>(null);
  const q = useQuery({ queryKey: [KEY, date], queryFn: () => api.get<CashDay>(`${KEY}?date=${date}`), enabled: !!date });
  const refresh = () => qc.invalidateQueries({ queryKey: [KEY] });
  const d = q.data;

  return (
    <>
      <PageHeader
        title={t.title}
        actions={
          <>
            <Input type="date" aria-label={t.day} className="w-44" value={date} onChange={(e) => setDate(e.target.value)} />
            <Button variant="secondary" disabled={!d} onClick={() => setDialog('move')}>
              <Diff className="size-4" aria-hidden />
              {t.move}
            </Button>
            <Button disabled={!d} onClick={() => setDialog('count')}>
              <Calculator className="size-4" aria-hidden />
              {t.count}
            </Button>
          </>
        }
      />
      <p className="mb-4 text-sm text-ink-muted">{t.hint}</p>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton kind="stats" />}
      {d && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              hero
              className="max-lg:col-span-2"
              icon={Wallet}
              label={t.now}
              value={formatSum(d.balance)}
              tone={d.balance < 0 ? 'alert' : 'brand'}
              hint={d.lastCount ? `${t.lastCount(formatDateTimeTashkent(d.lastCount.at), d.lastCount.by ?? '')} · ${diffText(d.lastCount.difference)}` : t.neverCounted}
            />
            <StatCard icon={ArrowDownLeft} label={t.income} value={formatSum(d.income)} />
            <StatCard icon={ArrowUpRight} label={t.outcome} value={formatSum(d.outcome)} tone="amber" />
            <StatCard className="max-lg:col-span-2" icon={Calculator} label={t.closing} value={formatSum(d.closing)} tone="indigo" hint={[`${t.opening}: ${formatSum(d.opening)}`, d.difference !== 0 && `${t.difference}: ${signed(d.difference)}`].filter(Boolean).join(' · ')} />
          </div>
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
            <div className="min-w-0 lg:col-span-2">
              <Section title={t.lines}>
                <Lines day={d} onChanged={refresh} />
              </Section>
            </div>
            <Section title={uz.finance.byMethod}>
              {PAYMENT_METHODS.map((m) => (
                <InfoRow key={m} label={uz.paymentMethod[m]} value={formatSum(d.byMethod[m])} />
              ))}
            </Section>
          </div>
        </div>
      )}
      {dialog === 'count' && d && <CountModal balance={d.balance} onClose={() => setDialog(null)} onDone={refresh} />}
      {dialog === 'move' && <MoveModal onClose={() => setDialog(null)} onDone={refresh} />}
    </>
  );
}
