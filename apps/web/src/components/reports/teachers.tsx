import { GraduationCap } from 'lucide-react';
import { formatSum, uz, type MonthReport } from '@edex/shared';
import { fullName } from '@/lib/options';
import { scoreTone } from '../lms/my-scores';
import { shareTone } from '../stat-card';
import { Card, cx, EmptyState, PersonAvatar } from '../ui';

const t = uz.reports;
const FILL = { brand: 'bg-brand-600', amber: 'bg-amber-600', alert: 'bg-alert-600', indigo: 'bg-indigo-600' } as const;

/** Bitta ko'rsatkich: qiymati va 0..1 ulush chizig'i */
function Metric({ label, value, share }: { label: string; value: string; share: number | null }) {
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="truncate text-ink-muted">{label}</span>
        <span className="font-semibold tabular-nums">{share === null ? '—' : value}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sand-200" aria-hidden>
        {share !== null && <div className={cx('h-full rounded-full', FILL[shareTone(share)])} style={{ width: `${share * 100}%` }} />}
      </div>
    </div>
  );
}

export function TeachersReport({ data }: { data: MonthReport }) {
  if (!data.teachers.length) return <EmptyState icon={GraduationCap} text={t.noTeachers} />;
  return (
    <div className="space-y-4">
      <p className="text-xs text-ink-muted">{t.teachersHint}</p>
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {data.teachers.map((x) => (
          <li key={x.teacher.id} className="min-w-0">
            <Card className="h-full space-y-4">
              <div className="flex items-center gap-3">
                <PersonAvatar name={fullName(x.teacher)} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{fullName(x.teacher)}</div>
                  <div className="text-xs text-ink-muted">
                    {t.groupsCount(x.groups)} · {t.students(x.students)}
                    {x.lost > 0 && <span className="font-medium text-alert-600"> · {t.lost(x.lost)}</span>}
                  </div>
                </div>
                {x.score === null ? (
                  <span className="shrink-0 text-xs text-ink-muted">{t.noScore}</span>
                ) : (
                  <div className="shrink-0 text-center">
                    <div className={cx('rounded-xl px-2.5 py-1 text-lg font-semibold tabular-nums', scoreTone(x.score / 10))}>{x.score}</div>
                    {x.rank !== null && <div className="mt-0.5 text-[11px] text-ink-muted">{t.rank(x.rank)}</div>}
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-x-5 gap-y-3">
                <Metric label={t.attendance} value={`${Math.round((x.attendance ?? 0) * 100)}%`} share={x.attendance} />
                <Metric label={t.grade} value={String(Math.round((x.grade ?? 0) * 10) / 10)} share={x.grade === null ? null : x.grade / 5} />
                <Metric label={t.homework} value={`${Math.round(x.homework ?? 0)}%`} share={x.homework === null ? null : x.homework / 100} />
                <Metric label={t.exam} value={`${x.exam}%`} share={x.exam === null ? null : x.exam / 100} />
              </div>
              <dl className="grid grid-cols-2 gap-5 border-t border-sand-100 pt-3 text-sm">
                {([[t.income, x.paid], [t.share, x.share]] as const).map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-xs text-ink-muted">{label}</dt>
                    <dd className="font-semibold break-words tabular-nums">{formatSum(value)}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
