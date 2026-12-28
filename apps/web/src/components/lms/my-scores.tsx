'use client';

import { ClipboardCheck, Star } from 'lucide-react';
import { useState } from 'react';
import { currentMonth, formatDateOnly, uz, weekdayOf, type MyScores as Scores } from '@edex/shared';
import { shareTone, StatCard } from '../stat-card';
import { cx, EmptyState, ErrorText, Input, Skeleton } from '../ui';
import { useLms } from './use-lms';

const t = uz.myScores;
const avg = (v: number[]) => (v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null);
/** Past natija ko'zga tashlansin: yashil — yaxshi, sariq — o'rta, qizil — past */
export const scoreTone = (share: number) => (share >= 0.8 ? 'bg-brand-50 text-brand-700' : share >= 0.6 ? 'bg-amber-50 text-amber-700' : 'bg-alert-50 text-alert-600');

/** O'quvchining darsdagi baholari va uy vazifasi natijalari, kunlar bo'yicha (yangisi tepada). */
export function MyScores({ groupId, studentId, initialMonth }: { groupId: string; /** ustoz ko'rayotgan o'quvchi */ studentId?: string; initialMonth?: string }) {
  const [month, setMonth] = useState(initialMonth ?? currentMonth());
  const q = useLms<Scores>(groupId, `/${studentId ? `scores/${studentId}` : 'my-scores'}?month=${month}`, !!month);
  const { grades = [], homeworks = [] } = q.data ?? {};
  const days = [...new Set([...grades, ...homeworks].map((x) => x.date))].sort().reverse();
  const grade = avg(grades.map((g) => g.score));
  const percent = avg(homeworks.flatMap((h) => (h.percent === null ? [] : [h.percent])));

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Input type="month" aria-label={uz.finance.month} className="w-44" value={month} onChange={(e) => setMonth(e.target.value)} />
      </div>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton kind="stats" />}
      {q.data && !days.length && <EmptyState icon={Star} text={t.empty} />}
      {days.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <StatCard icon={Star} label={t.avgGrade} value={grade ?? '—'} tone={grade === null ? 'brand' : shareTone(grade / 5)} share={grade === null ? null : grade / 5} hint={uz.stat.outOf(5)} />
            <StatCard
              icon={ClipboardCheck}
              label={t.avgHomework}
              value={percent === null ? '—' : `${Math.round(percent)}%`}
              tone={percent === null ? 'brand' : shareTone(percent / 100)}
              share={percent === null ? null : percent / 100}
              hint={uz.stat.outOf(100)}
            />
          </div>
          <ul className="divide-y divide-sand-100 rounded-(--radius-card) bg-white ring-1 ring-sand-200">
            {days.map((d) => {
              const g = grades.find((x) => x.date === d);
              return (
                <li key={d} className="space-y-2 px-4 py-3.5">
                  <div className="flex min-h-9 items-center justify-between gap-3">
                    <span>
                      <span className="font-mono text-sm font-medium">{formatDateOnly(d)}</span>
                      <span className="ml-2 text-sm text-ink-muted">{uz.journal.weekdays[weekdayOf(d) - 1]}</span>
                    </span>
                    {g && (
                      <span aria-label={`${uz.grades.tab}: ${g.score}`} className={cx('grid size-9 place-items-center rounded-xl font-mono text-lg font-semibold', scoreTone(g.score / 5))}>
                        {g.score}
                      </span>
                    )}
                  </div>
                  {homeworks
                    .filter((h) => h.date === d)
                    .map((h) => (
                      <div key={h.id} className="flex items-center justify-between gap-3 text-sm">
                        <span className="flex min-w-0 items-center gap-2 text-ink-soft">
                          <ClipboardCheck className="size-4 shrink-0 text-ink-muted" aria-hidden />
                          <span className="min-w-0 break-words">{h.title}</span>
                        </span>
                        {h.percent === null ? (
                          <span className="shrink-0 text-xs text-ink-muted">{t.notChecked}</span>
                        ) : (
                          <span className={cx('shrink-0 rounded-full px-2.5 py-0.5 font-mono font-semibold', scoreTone(h.percent / 100))}>{h.percent}%</span>
                        )}
                      </div>
                    ))}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
