import { Banknote, ChevronDown, GraduationCap, Landmark, ReceiptText } from 'lucide-react';
import Link from 'next/link';
import { formatSum, uz, type MonthReport } from '@edex/shared';
import { Section } from '../report-parts';
import { StatCard } from '../stat-card';
import { EmptyState } from '../ui';

const t = uz.reports;
type Line = { charged: number; paid: number; teacherShare: number };
const sum = (rows: Line[], k: keyof Line) => rows.reduce((s, r) => s + r[k], 0);

function Money({ line }: { line: Line }) {
  return (
    <dl className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-ink-muted tabular-nums">
      {([[t.charged, line.charged], [t.teacherShare, line.teacherShare], [t.net, line.paid - line.teacherShare]] as const).map(([label, value]) => (
        <div key={label} className="flex gap-1">
          <dt>{label}:</dt>
          <dd className="font-medium text-ink-soft">{formatSum(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function CoursesReport({ data }: { data: MonthReport }) {
  const rows = data.courses;
  const [paid, charged, share] = [sum(rows, 'paid'), sum(rows, 'charged'), sum(rows, 'teacherShare')];
  if (!rows.length) return <EmptyState icon={Banknote} text={t.noMoney} />;
  const max = Math.max(1, ...rows.map((r) => r.paid));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard hero icon={Landmark} label={t.net} value={formatSum(paid - share)} hint={t.netHint} />
        <StatCard icon={Banknote} label={t.paid} value={formatSum(paid)} delta={{ value: paid, prev: data.prevPaid, format: formatSum }} />
        <StatCard icon={ReceiptText} label={t.charged} value={formatSum(charged)} tone="amber" share={charged > 0 ? paid / charged : null} hint={charged > 0 ? t.ofCharged(Math.round((paid / charged) * 100)) : undefined} />
        <StatCard icon={GraduationCap} label={t.teacherShare} value={formatSum(share)} tone="indigo" share={paid > 0 ? share / paid : null} hint={paid > 0 ? uz.stat.ofIncome(Math.round((share / paid) * 100)) : undefined} />
      </div>
      <Section title={t.coursesTitle} hint={t.coursesHint}>
        <ul className="divide-y divide-sand-100">
          {rows.map((c) => (
            <li key={c.name ?? ''}>
              <details className="group py-3">
                <summary className="cursor-pointer list-none space-y-1.5 rounded-lg [&::-webkit-details-marker]:hidden">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 font-medium break-words">{c.name ?? t.noCourse}</span>
                    <span className="shrink-0 font-semibold tabular-nums">{formatSum(c.paid)}</span>
                  </div>
                  <div className="h-3 overflow-hidden rounded bg-sand-100">
                    <div className="h-full rounded bg-brand-600" style={{ width: `${(c.paid / max) * 100}%` }} />
                  </div>
                  <div className="flex items-end justify-between gap-3">
                    <Money line={c} />
                    <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-brand-700">
                      {t.groupsCount(c.groups.length)}
                      <ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden />
                    </span>
                  </div>
                </summary>
                <ul className="mt-3 space-y-3 border-l-2 border-sand-200 pl-4">
                  {c.groups.map((g) => (
                    <li key={g.id ?? g.name} className="space-y-0.5 text-sm">
                      <div className="flex items-baseline justify-between gap-3">
                        {g.id ? (
                          <Link href={`/admin/groups/${g.id}`} className="min-w-0 truncate font-medium text-brand-700 hover:underline">{g.name}</Link>
                        ) : (
                          <span className="min-w-0 truncate font-medium">{g.name}</span>
                        )}
                        <span className="shrink-0 tabular-nums">{formatSum(g.paid)}</span>
                      </div>
                      <Money line={g} />
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
