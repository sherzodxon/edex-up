'use client';

import { useState } from 'react';
import { uz, type AwardResult, type GroupCoins } from '@edex/shared';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { Gem } from 'lucide-react';
import { toast } from '../feedback';
import { Badge, Button, Card, cx, EmptyState, ErrorText, SelectRow, Skeleton } from '../ui';
import { useLms } from './use-lms';

const t = uz.coins;

/** Qoida bo'yicha coin berish (ustoz/admin). Oxirgi berishni bekor qilish mumkin. */
export function Coins({ groupId }: { groupId: string }) {
  const data = useLms<GroupCoins>(groupId, '/coins');
  const [ruleId, setRuleId] = useState<string>();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [last, setLast] = useState<AwardResult | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  async function give() {
    if (!ruleId) return setError(t.selectRule);
    if (!selected.size) return setError(t.selectStudents);
    setBusy(true);
    setError(undefined);
    try {
      const result = await api.post<AwardResult>(`/groups/${groupId}/coins`, { ruleId, studentIds: [...selected] });
      setLast(result);
      if (result.skipped.length) toast.info(t.skipped(result.skipped.map(fullName).join(', ')));
      setSelected(new Set());
      data.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    if (!last) return;
    try {
      await Promise.all(last.txIds.map((id) => api.post(`/groups/${groupId}/coins/${id}/undo`)));
      setLast(null);
      data.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (data.isLoading) return <Skeleton />;
  if (!data.data) return <ErrorText>{data.error?.message}</ErrorText>;
  const { rules, students, canGive } = data.data;
  if (!canGive) return <EmptyState small icon={Gem} text={t.teacherOff} />;

  return (
    <Card>
      {rules.length === 0 ? (
        <p className="text-sm text-sand-500">{t.noRules}</p>
      ) : (
        <div className="mb-4 flex flex-wrap gap-2" role="radiogroup" aria-label={t.selectRule}>
          {rules.map((r) => (
            <button
              key={r.id}
              type="button"
              role="radio"
              aria-checked={ruleId === r.id}
              onClick={() => setRuleId(r.id)}
              className={cx(
                'rounded-xl px-3 py-2 text-sm font-medium ring-1 transition-colors',
                ruleId === r.id ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white ring-sand-200 hover:bg-sand-100',
              )}
            >
              {r.name}{' '}
              <b className={cx(ruleId !== r.id && (r.amount < 0 ? 'text-alert-600' : 'text-brand-700'))}>
                {r.amount > 0 ? '+' : ''}
                {r.amount}
              </b>
            </button>
          ))}
        </div>
      )}

      <div className="mb-2 flex justify-end">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setSelected(selected.size === students.length ? new Set() : new Set(students.map((x) => x.student.id)))}
        >
          {selected.size === students.length ? uz.chat.clearAll : uz.common.all}
        </Button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {students.map(({ student, balance, blocked }) => (
          <SelectRow
            key={student.id}
            selected={selected.has(student.id)}
            onToggle={() => toggle(student.id)}
            right={
              <span className="inline-flex items-center gap-1 text-sm text-ink-muted">
                {blocked && <Badge tone="amber">{t.debtor}</Badge>}
                <Gem className="size-3.5" aria-hidden />
                {balance}
              </span>
            }
          >
            {fullName(student)}
          </SelectRow>
        ))}
      </div>

      <ErrorText>{error}</ErrorText>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button onClick={give} disabled={busy || !ruleId || !selected.size}>
          {t.give}
          {selected.size > 0 && ` (${selected.size})`}
        </Button>
        {last && (
          <span className="flex items-center gap-2 text-sm text-brand-700">
            {t.given(last.txIds.length, last.amount)}
            <Button size="sm" variant="ghost" onClick={undo}>
              {t.undo}
            </Button>
          </span>
        )}
      </div>
    </Card>
  );
}
