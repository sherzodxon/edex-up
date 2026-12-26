import { BadgePercent, CalendarClock, Users } from 'lucide-react';
import Link from 'next/link';
import { formatSum, uz, type MonthReport } from '@edex/shared';
import { fullName } from '@/lib/options';
import { Section } from '../report-parts';
import { StatCard } from '../stat-card';
import { Badge, EmptyState } from '../ui';

const t = uz.reports;

export function DiscountsReport({ data }: { data: MonthReport }) {
  const rows = data.discounts;
  if (!data.chargesReady) return <EmptyState icon={CalendarClock} text={t.notCharged} hint={t.notChargedHint} />;
  if (!rows.length) return <EmptyState icon={BadgePercent} text={t.noDiscounts} />;
  const given = rows.reduce((s, r) => s + r.amount, 0);
  const full = given + data.courses.reduce((s, c) => s + c.charged, 0);
  const students = new Set(rows.map((r) => r.student.id)).size;
  const free = new Set(rows.filter((r) => r.percent === 100).map((r) => r.student.id)).size;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <StatCard icon={BadgePercent} label={t.given} value={formatSum(given)} tone="amber" share={full > 0 ? given / full : null} hint={full > 0 ? t.givenHint(Math.round((given / full) * 100)) : undefined} />
        <StatCard icon={Users} label={t.discounted} value={students} hint={free ? t.free(free) : t.noFree} />
      </div>
      <Section title={t.discountsTitle} hint={t.discountsHint}>
        <ul className="divide-y divide-sand-100">
          {rows.map((r) => (
            <li key={`${r.student.id}-${r.group}-${r.percent}`} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <div className="min-w-0">
                <Link href={`/admin/students/${r.student.id}`} className="block truncate font-medium hover:text-brand-700 hover:underline">{fullName(r.student)}</Link>
                <span className="block truncate text-xs text-ink-muted">{r.group}</span>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <Badge tone={r.percent === 100 ? 'amber' : 'brand'}>{r.percent}%</Badge>
                <span className="font-semibold tabular-nums">{formatSum(r.amount)}</span>
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
