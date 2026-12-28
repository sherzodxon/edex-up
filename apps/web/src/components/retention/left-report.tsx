'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { GraduationCap, ListChecks, UserCheck, UserX } from 'lucide-react';
import { useState } from 'react';
import { formatDateTashkent, formatPhone, LEAD_REPORT_MONTHS, uz, type LeftReport, type LeftShare } from '@edex/shared';
import { Pagination, usePaged } from '@/components/pagination';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { BarRow, Pills, Section } from '../report-parts';
import { shareTone, StatCard } from '../stat-card';
import { Badge, EmptyState, ErrorText, Skeleton } from '../ui';

const t = uz.retention;
const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

/** Ketganlar soni va qolganlar ulushi (kurs yoki ustoz bo'yicha) */
function Shares({ title, rows }: { title: string; rows: LeftShare[] }) {
  return (
    <Section title={title} hint={t.keptNote}>
      <ul className="space-y-3">
        {rows.map((r) => (
          <BarRow key={r.id} tone="alert" label={r.name} value={t.keptRow(r.count, pct(r.staying, r.staying + r.count))} share={r.count / rows[0].count} />
        ))}
      </ul>
    </Section>
  );
}

export function LeftReportView() {
  const [months, setMonths] = useState<number>(3);
  const q = useQuery({
    queryKey: ['/admin/retention', 'left', months],
    queryFn: () => api.get<LeftReport>(`/admin/retention/left?months=${months}`),
    placeholderData: keepPreviousData,
  });
  const d = q.data;
  const { rows, pager } = usePaged(d?.rows ?? [], String(months));
  const [top, next] = d?.reasons ?? [];
  const lead = top && top.count > (next?.count ?? 0) ? top : null;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Pills label={uz.leadReport.period} options={LEAD_REPORT_MONTHS.map((m) => ({ value: m, label: uz.leadReport.months(m) }))} value={months} onChange={setMonths} />
        <p className="text-xs text-ink-muted">{t.leftHint}</p>
      </div>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton kind="stats" />}
      {d && !d.rows.length && <EmptyState icon={UserX} text={t.leftEmpty} />}
      {d && d.rows.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard icon={UserX} label={t.lost} value={d.lost} tone="alert" hint={t.lostHint(d.fromCenter)} />
            <StatCard
              icon={UserCheck}
              label={t.kept}
              value={`${pct(d.staying, d.staying + d.lost)}%`}
              tone={shareTone(d.staying / (d.staying + d.lost || 1))}
              share={d.staying / (d.staying + d.lost || 1)}
              hint={t.keptHint(d.lost, d.staying)}
            />
            <StatCard icon={GraduationCap} label={t.finished} value={d.finished} hint={t.finishedHint} />
            <StatCard
              icon={ListChecks}
              label={t.topReason}
              tone="amber"
              value={<span className="font-sans text-lg sm:text-xl">{lead ? t.reasons[lead.reason] : uz.common.none}</span>}
              hint={lead ? t.shareOf(pct(lead.count, d.lost)) : t.topReasonNone}
            />
          </div>
          {d.lost > 0 && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Section title={t.byReason}>
                <ul className="space-y-3">
                  {d.reasons.map((r) => (
                    <BarRow key={r.reason} tone="alert" label={t.reasons[r.reason]} value={`${r.count} · ${pct(r.count, d.lost)}%`} share={r.count / d.reasons[0].count} />
                  ))}
                </ul>
              </Section>
              <Section title={t.byTenure}>
                <ul className="space-y-3">
                  {d.tenure.map((n, i) => (
                    <BarRow key={i} label={t.tenures[i]} value={`${n} · ${pct(n, d.lost)}%`} share={n / Math.max(...d.tenure, 1)} />
                  ))}
                </ul>
              </Section>
              {d.teachers.length > 0 && <Shares title={t.byTeacher} rows={d.teachers} />}
              {d.courses.length > 0 && <Shares title={t.byCourse} rows={d.courses} />}
            </div>
          )}
          <Section title={t.people} hint={d.lost + d.finished > d.rows.length ? uz.dash.shown(d.rows.length, d.lost + d.finished) : undefined}>
            <ul className="divide-y divide-sand-100">
              {rows.map((r) => (
                <li key={r.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3 text-sm">
                  <div className="min-w-0">
                    <div className="font-medium">{fullName(r.student)}</div>
                    <div className="text-xs text-ink-muted">{[formatDateTashkent(r.at), r.groups.join(', '), r.days !== null && t.studied(r.days), formatPhone(r.student.phone)].filter(Boolean).join(' · ')}</div>
                    {r.note && <p className="mt-1 break-words whitespace-pre-line text-ink-soft">{r.note}</p>}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Badge tone={r.reason === 'FINISHED' ? 'green' : 'red'}>{t.reasons[r.reason]}</Badge>
                    {r.fromCenter && <Badge>{t.center}</Badge>}
                  </div>
                </li>
              ))}
            </ul>
            <Pagination {...pager} />
          </Section>
        </>
      )}
    </div>
  );
}
