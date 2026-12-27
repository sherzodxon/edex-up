'use client';

import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, Pencil, Target, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { isDirector, formatMonth, formatSum, monthPlanSchema, planProgress, todayTashkent, uz, type MonthPlanRow, type MonthPlanState } from '@edex/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { EntityForm } from '../entity-form';
import { toast } from '../feedback';
import { Section } from '../report-parts';
import { StatCard, type StatTone } from '../stat-card';
import { Button, cx, EmptyState, ErrorText, Skeleton } from '../ui';

const t = uz.monthPlan;
const TONE: Record<MonthPlanState, StatTone> = { DONE: 'brand', ON_TRACK: 'brand', BEHIND: 'amber', MISSED: 'alert' };
const FILL = { DONE: 'bg-brand-600', ON_TRACK: 'bg-brand-600', BEHIND: 'bg-amber-600', MISSED: 'bg-alert-600' };
const METRICS = [
  { key: 'income', icon: Banknote, format: formatSum },
  { key: 'newStudents', icon: UserPlus, format: uz.monthPlan.count },
] as const;

/** Reja va fakt kartalari: hisobot sahifasida va bosh sahifada. Rejasi yo'q ko'rsatkich faktini ko'rsatadi. */
export function PlanCards({ row, href }: { row: MonthPlanRow; href?: string }) {
  const today = todayTashkent();
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {METRICS.map(({ key, icon, format }) => {
        const { plan, fact } = row[key];
        const p = plan === null ? null : planProgress(fact, plan, row.month, today);
        return (
          <StatCard
            key={key}
            icon={icon}
            label={t[key]}
            value={format(fact)}
            tone={p ? TONE[p.state] : 'indigo'}
            share={p?.share}
            href={href}
            hint={
              p ? (
                <>
                  <span className="block font-medium text-ink-soft">
                    {p.state === 'DONE' ? t.done(p.percent) : p.state === 'MISSED' ? t.missed(p.percent, format(p.left)) : t.progress(p.percent, format(p.left))}
                  </span>
                  {[t.planned(format(plan!)), row.month === today.slice(0, 7) && t.passed(Math.round(p.passed * 100))].filter(Boolean).join(' · ')}
                </>
              ) : (
                t.noTarget
              )
            }
          />
        );
      })}
    </div>
  );
}

export function PlanReport({ month }: { month: string }) {
  const director = isDirector(useAuth().user);
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const q = useQuery({ queryKey: ['/admin/reports/plan', month], queryFn: () => api.get<MonthPlanRow[]>(`/admin/reports/plan?month=${month}`), placeholderData: keepPreviousData });
  const [row, prev] = q.data ?? [];
  const today = todayTashkent();
  const set = !!row && METRICS.some((m) => row[m.key].plan !== null);
  const field = (key: 'income' | 'newStudents') => t.fieldHint(formatMonth(prev.month), METRICS.find((m) => m.key === key)!.format(prev[key].fact));
  return (
    <>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton kind="stats" />}
      {row && (
        <div className={cx('space-y-4 transition-opacity', q.isPlaceholderData && 'opacity-50')}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg">{t.title(formatMonth(row.month))}</h2>
            {director && (
              <Button keepLabel disabled={q.isPlaceholderData} onClick={() => setEditing(true)}>
                {set ? <Pencil className="size-4" aria-hidden /> : <Target className="size-4" aria-hidden />}
                {set ? t.edit : t.set}
              </Button>
            )}
          </div>
          {set ? <PlanCards row={row} /> : <EmptyState icon={Target} text={t.none} hint={director ? t.noneHint : undefined} />}
          <Section title={t.history} hint={t.historyHint}>
            <ul className="divide-y divide-sand-100">
              {q.data!.map((r) => (
                <li key={r.month} className="grid grid-cols-1 gap-x-6 gap-y-3 py-3 text-sm md:grid-cols-[9rem_1fr_1fr]">
                  <span className="font-medium">{formatMonth(r.month)}</span>
                  {METRICS.map(({ key, format }) => {
                    const { plan, fact } = r[key];
                    const p = plan === null ? null : planProgress(fact, plan, r.month, today);
                    return (
                      <div key={key} className="min-w-0">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-xs text-ink-muted">{t[key]}</span>
                          <span className="font-medium tabular-nums">
                            {format(fact)}
                            {p && <span className="font-normal text-ink-muted"> / {format(plan!)}</span>}
                          </span>
                        </div>
                        {p ? (
                          <div className="mt-1 flex items-center gap-2">
                            <div className="h-2 flex-1 overflow-hidden rounded bg-sand-100" aria-hidden>
                              <div className={cx('h-full rounded', FILL[p.state])} style={{ width: `${Math.min(1, p.share) * 100}%` }} />
                            </div>
                            <span className="w-11 text-right text-xs tabular-nums">{p.percent}%</span>
                          </div>
                        ) : (
                          <p className="text-right text-xs text-ink-muted">{t.noTarget}</p>
                        )}
                      </div>
                    );
                  })}
                </li>
              ))}
            </ul>
          </Section>
        </div>
      )}
      {editing && row && (
        <EntityForm
          title={t.title(formatMonth(row.month))}
          fields={[
            { name: 'income', label: t.incomeField, type: 'money', hint: field('income') },
            { name: 'newStudents', label: t.studentsField, type: 'number', hint: field('newStudents') },
          ]}
          initial={{ income: String(row.income.plan ?? ''), newStudents: String(row.newStudents.plan ?? '') }}
          schema={monthPlanSchema}
          onClose={() => setEditing(false)}
          onSubmit={async (d) => {
            await api.put(`/admin/reports/plan/${row.month}`, d);
            toast.success(uz.common.saved);
            setEditing(false);
            for (const key of ['/admin/reports/plan', '/admin/stats']) void qc.invalidateQueries({ queryKey: [key] });
          }}
        />
      )}
    </>
  );
}
