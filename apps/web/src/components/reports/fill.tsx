import { Armchair, TrendingUp, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { formatSum, uz, type MonthReport } from '@edex/shared';
import { Section } from '../report-parts';
import { shareTone, StatCard } from '../stat-card';
import { cx, EmptyState } from '../ui';

const t = uz.reports;
const FILL = { brand: 'bg-brand-600', amber: 'bg-amber-600', alert: 'bg-alert-600', indigo: 'bg-indigo-600' } as const;

export function FillReport({ data }: { data: MonthReport }) {
  if (!data.fill.length) return <EmptyState icon={UsersRound} text={t.noGroups} />;
  const sized = data.fill.flatMap((g) => (g.capacity ? [{ ...g, capacity: g.capacity }] : []));
  const capacity = sized.reduce((s, g) => s + g.capacity, 0);
  const students = sized.reduce((s, g) => s + g.students, 0);
  const open = sized.filter((g) => g.capacity > g.students);
  const share = capacity ? students / capacity : null;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard icon={UsersRound} label={t.fillShare} value={share === null ? '—' : `${Math.round(share * 100)}%`} share={share} tone={share === null ? 'brand' : shareTone(share)} hint={t.seats(students, capacity)} />
        <StatCard icon={Armchair} label={t.freeSeats} value={open.reduce((s, g) => s + g.capacity - g.students, 0)} tone="indigo" hint={t.openGroups(open.length)} />
        <StatCard className="max-lg:col-span-2" icon={TrendingUp} label={t.potential} value={formatSum(open.reduce((s, g) => s + (g.capacity - g.students) * g.price, 0))} hint={t.potentialHint} />
      </div>
      <Section title={t.fillTitle} hint={t.fillHint}>
        <ul className="grid grid-cols-1 gap-x-8 gap-y-4 lg:grid-cols-2">
          {data.fill.map((g) => {
            const free = g.capacity === null ? null : g.capacity - g.students;
            const part = g.capacity ? g.students / g.capacity : 0;
            return (
              <li key={g.group.id} className="min-w-0 space-y-1 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <Link href={`/admin/groups/${g.group.id}`} className="min-w-0 truncate font-medium text-brand-700 hover:underline">{g.group.name}</Link>
                  <span className="shrink-0 font-semibold tabular-nums">{g.capacity === null ? g.students : `${g.students} / ${g.capacity}`}</span>
                </div>
                <div className="h-3 overflow-hidden rounded bg-sand-100">
                  <div className={cx('h-full rounded', FILL[shareTone(part)])} style={{ width: `${Math.min(1, part) * 100}%` }} />
                </div>
                <div className="flex justify-between gap-3 text-xs text-ink-muted">
                  <span className="min-w-0 truncate">{[g.course, g.teacher].filter(Boolean).join(' · ')}</span>
                  <span className={cx('shrink-0', free !== null && free < 0 && 'font-medium text-alert-600')}>
                    {free === null ? t.noRoom : free > 0 ? t.freeIn(free) : free === 0 ? t.full : t.over(-free)}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      </Section>
    </div>
  );
}
