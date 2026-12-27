'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Funnel, Hourglass, UserCheck, UserX } from 'lucide-react';
import { useState } from 'react';
import { LEAD_REPORT_MONTHS, uz, type LeadReport } from '@edex/shared';
import { api } from '@/lib/api';
import { LeadFlowChart } from '../charts';
import { BarRow, Pills, Section } from '../report-parts';
import { StatCard } from '../stat-card';
import { cx, EmptyState, ErrorText, Skeleton } from '../ui';
import { LEADS_KEY } from './fields';

const t = uz.leadReport;
const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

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
        <Pills label={t.period} options={LEAD_REPORT_MONTHS.map((m) => ({ value: m, label: t.months(m) }))} value={months} onChange={setMonths} />
        <p className="text-xs text-ink-muted">{t.hint}</p>
      </div>

      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton kind="stats" />}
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
