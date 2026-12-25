'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Funnel, Hourglass, UserCheck, UserX } from 'lucide-react';
import { useState } from 'react';
import { LEAD_REPORT_MONTHS, uz, type LeadReport } from '@edex/shared';
import { api } from '@/lib/api';
import { LeadFlowChart } from '../charts';
import { StatCard } from '../stat-card';
import { Card, cx, EmptyState, ErrorText, Spinner } from '../ui';
import { LEADS_KEY } from './fields';

const t = uz.leadReport;
const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

function Section({ title, hint, children, className }: { title: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <Card className={cx('min-w-0 space-y-4', className)}>
      <div>
        <h2 className="text-lg">{title}</h2>
        {hint && <p className="text-xs text-ink-muted">{hint}</p>}
      </div>
      {children}
    </Card>
  );
}

/** Nomi, qiymati va ulush chizig'i (0..1) */
function BarRow({ label, value, share, note, tone = 'brand' }: { label: string; value: string; share: number; note?: string; tone?: 'brand' | 'alert' }) {
  return (
    <li className="text-sm">
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <span className="min-w-0 font-medium break-words">{label}</span>
        <span className="shrink-0 text-ink-muted tabular-nums">{value}</span>
      </div>
      <div className="h-3 overflow-hidden rounded bg-sand-100">
        <div className={cx('h-full rounded', tone === 'alert' ? 'bg-alert-600' : 'bg-brand-600')} style={{ width: `${share * 100}%` }} />
      </div>
      {note && <p className="mt-1 text-xs text-alert-600">{note}</p>}
    </li>
  );
}

export default function LeadReportView() {
  const [months, setMonths] = useState<number>(3);
  const q = useQuery({
    queryKey: [LEADS_KEY, 'report', months],
    queryFn: () => api.get<LeadReport>(`${LEADS_KEY}/report?months=${months}`),
    placeholderData: keepPreviousData,
  });
  const d = q.data;
  // teng bo'lsa hech biri "eng ko'p" emas
  const [top, next] = [...(d?.funnel ?? [])].sort((a, b) => b.lost - a.lost);
  const worst = top && top.lost > (next?.lost ?? 0) ? top : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="radiogroup" aria-label={t.period} className="flex flex-wrap gap-2">
          {LEAD_REPORT_MONTHS.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={m === months}
              onClick={() => setMonths(m)}
              className={cx('min-h-10 rounded-full px-4 text-sm font-medium ring-1 transition-colors', m === months ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-ink-soft ring-sand-200 hover:bg-sand-50')}
            >
              {t.months(m)}
            </button>
          ))}
        </div>
        <p className="text-xs text-ink-muted">{t.hint}</p>
      </div>

      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Spinner />}
      {d && (
        <>
          {!d.total ? (
            <EmptyState icon={Funnel} text={t.empty} />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard icon={Funnel} label={t.total} value={d.total} tone="indigo" hint={t.stillOpen(d.open)} />
                <StatCard icon={UserCheck} label={t.won} value={d.won} share={d.won / d.total} hint={t.share(pct(d.won, d.total))} />
                <StatCard icon={UserX} label={t.lost} value={d.lost} tone="alert" share={d.lost / d.total} hint={t.share(pct(d.lost, d.total))} />
                <StatCard icon={Hourglass} label={t.days} value={d.daysToWon === null ? uz.common.none : t.daysValue(d.daysToWon)} tone="amber" hint={t.daysHint} />
              </div>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Section title={t.funnel} hint={worst ? t.worst(worst.name, worst.lost) : t.funnelHint}>
                  <ol className="space-y-3">
                    {d.funnel.map((s) => (
                      <BarRow key={s.id} label={s.name} value={`${s.reached} · ${pct(s.reached, d.total)}%`} share={s.reached / d.total} note={s.lost ? t.lostHere(s.lost) : undefined} />
                    ))}
                    <BarRow label={t.won} value={`${d.won} · ${pct(d.won, d.total)}%`} share={d.won / d.total} />
                  </ol>
                </Section>
                <Section title={t.sources} hint={t.sourcesHint}>
                  <ul className="space-y-3">
                    {d.sources.map((s) => (
                      <BarRow
                        key={s.source ?? 'none'}
                        label={s.source ? uz.leads.sources[s.source] : t.noSource}
                        value={t.sourceRow(s.total, s.won, pct(s.won, s.total))}
                        share={s.total / d.sources[0].total}
                      />
                    ))}
                  </ul>
                </Section>
              </div>
            </>
          )}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {d.total > 0 && (
              <Section title={t.reasons}>
                {d.reasons.length ? (
                  <ul className="space-y-3">
                    {d.reasons.map((r) => (
                      <BarRow key={r.reason} tone="alert" label={uz.leads.reasons[r.reason]} value={`${r.count} · ${pct(r.count, d.lost)}%`} share={r.count / d.reasons[0].count} />
                    ))}
                  </ul>
                ) : (
                  <EmptyState bare small icon={UserCheck} text={t.noLost} />
                )}
              </Section>
            )}
            <Section title={t.flow} hint={t.flowHint} className={cx(!d.total && 'lg:col-span-2')}>
              <LeadFlowChart data={d.flow} />
            </Section>
          </div>
        </>
      )}
    </div>
  );
}
