'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { CalendarCheck, ClipboardCheck, GraduationCap, Star, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { currentMonth, formatDateOnly, formatDateTashkent, formatMonth, uz, weekdayOf, type StudentActivity, type StudentOverview } from '@edex/shared';
import { api } from '@/lib/api';
import { FreezeHistory, memberStatusTone } from '../group/members';
import { scoreTone } from '../lms/my-scores';
import { Section } from '../report-parts';
import { shareTone, StatCard } from '../stat-card';
import { Badge, cx, EmptyState, ErrorText, Input, Skeleton } from '../ui';

const t = uz.studentPage;
const ATTENDANCE = { PRESENT: 'green', LATE: 'amber', ABSENT: 'red' } as const;
const VERDICT = { PASSED: 'green', CONDITIONAL: 'amber', FAILED: 'red' } as const;
const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const pill = 'shrink-0 rounded-full px-2.5 py-0.5 text-sm font-semibold tabular-nums';

/** O'qish: tanlangan oydagi darslari, yonida guruhlari va imtihonlari */
export function StudyTab({ data }: { data: StudentOverview }) {
  const [month, setMonth] = useState(currentMonth());
  const q = useQuery({
    queryKey: ['/admin/students', data.student.id, 'activity', month],
    queryFn: () => api.get<StudentActivity>(`/admin/students/${data.student.id}/activity?month=${month}`),
    enabled: !!month,
    placeholderData: keepPreviousData,
  });
  const days = q.data ?? [];
  const marks = days.flatMap((d) => (d.attendance ? [d.attendance] : []));
  const came = marks.filter((m) => m !== 'ABSENT').length;
  const grades = days.flatMap((d) => (d.score === null ? [] : [d.score]));
  const homeworks = days.flatMap((d) => d.homeworks);
  const checked = homeworks.flatMap((h) => (h.percent === null ? [] : [h.percent]));
  const manyGroups = data.groups.length > 1;
  const share = marks.length ? came / marks.length : null;
  const grade = grades.length ? avg(grades) : null;
  const percent = checked.length ? avg(checked) : null;

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
      <div className="min-w-0 space-y-4 lg:col-span-2">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg">{t.lessons}</h2>
          <Input type="month" aria-label={uz.finance.month} className="w-44" value={month} onChange={(e) => setMonth(e.target.value)} />
        </div>
        <ErrorText>{q.error?.message}</ErrorText>
        {q.isLoading && <Skeleton kind="stats" />}
        {q.data && !days.length && <EmptyState small icon={CalendarCheck} text={t.noLessons} />}
        {days.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <StatCard
                className="max-sm:col-span-2"
                icon={CalendarCheck}
                label={t.attendance}
                value={share === null ? '—' : `${Math.round(share * 100)}%`}
                share={share}
                tone={share === null ? 'brand' : shareTone(share)}
                hint={marks.length ? t.attended(came, marks.length) : t.noMarks}
              />
              <StatCard icon={Star} label={t.avgGrade} value={grade === null ? '—' : Math.round(grade * 10) / 10} share={grade === null ? null : grade / 5} tone={grade === null ? 'brand' : shareTone(grade / 5)} hint={grades.length ? t.graded(grades.length) : t.noMarks} />
              <StatCard
                icon={ClipboardCheck}
                label={t.homework}
                value={percent === null ? '—' : `${Math.round(percent)}%`}
                share={percent === null ? null : percent / 100}
                tone={percent === null ? 'brand' : shareTone(percent / 100)}
                hint={homeworks.length > checked.length ? t.homeworkMissing(homeworks.length - checked.length) : t.homeworkDone(homeworks.length)}
              />
            </div>
            <ul className="divide-y divide-sand-100 rounded-(--radius-card) bg-white ring-1 ring-sand-200">
              {days.map((d) => (
                <li key={d.date + d.group.id} className="space-y-1.5 px-4 py-3">
                  <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="text-sm">
                      <span className="font-medium tabular-nums">{formatDateOnly(d.date)}</span>
                      <span className="ml-2 text-ink-muted">{[uz.journal.weekdays[weekdayOf(d.date) - 1], manyGroups && d.group.name].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      {d.attendance && <Badge tone={ATTENDANCE[d.attendance]}>{uz.attendanceStatus[d.attendance]}</Badge>}
                      {d.score !== null && (
                        <span aria-label={`${uz.grades.tab}: ${d.score}`} className={cx('grid size-8 place-items-center rounded-xl font-semibold', scoreTone(d.score / 5))}>
                          {d.score}
                        </span>
                      )}
                    </span>
                  </div>
                  {d.homeworks.map((h) => (
                    <div key={h.id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2 text-ink-soft">
                        <ClipboardCheck className="size-4 shrink-0 text-ink-muted" aria-hidden />
                        <span className="min-w-0 break-words">{h.title}</span>
                      </span>
                      {h.percent === null ? <span className="shrink-0 text-xs text-ink-muted">{uz.myScores.notChecked}</span> : <span className={cx(pill, scoreTone(h.percent / 100))}>{h.percent}%</span>}
                    </div>
                  ))}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="min-w-0 space-y-4">
        <Section title={t.groups}>
          {!data.groups.length && <EmptyState bare small icon={UsersRound} text={t.noGroups} />}
          <ul className="divide-y divide-sand-100">
            {data.groups.map((g) => (
              <li key={g.group.id} className={cx('py-2.5 text-sm', g.leftAt && 'opacity-60')}>
                <div className="flex items-center justify-between gap-2">
                  <Link href={`/admin/groups/${g.group.id}`} className="min-w-0 truncate font-medium text-brand-700 hover:underline">
                    {g.group.name}
                  </Link>
                  <span className="flex shrink-0 flex-wrap justify-end gap-1">
                    {g.active && <Badge tone={memberStatusTone[g.status]}>{uz.memberStatus[g.status]}</Badge>}
                    {g.discountPercent > 0 && !g.leftAt && <Badge tone="brand">{t.discount(g.discountPercent)}</Badge>}
                  </span>
                </div>
                <div className="text-xs text-ink-muted">{[g.course, g.teacher].filter(Boolean).join(' · ')}</div>
                <div className="text-xs text-ink-muted">{g.leftAt ? t.leftAt(formatDateTashkent(g.leftAt)) : t.since(formatDateTashkent(g.joinedAt))}</div>
              </li>
            ))}
          </ul>
        </Section>
        {data.freezes.length > 0 && (
          <Section title={uz.freeze.history}>
            <FreezeHistory items={data.freezes} label={(f) => f.group} />
          </Section>
        )}
        {data.exams.length + data.foundation.length > 0 && (
          <Section title={t.exams}>
            <ul className="divide-y divide-sand-100 text-sm">
              {data.exams.map((e) => (
                <li key={e.examId} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <Link href={`/admin/exams/${e.examId}`} className="block font-medium hover:text-brand-700 hover:underline">{formatMonth(e.month)}</Link>
                    <span className="block truncate text-xs text-ink-muted">{e.group}</span>
                  </span>
                  {e.absent ? <Badge tone="red">{t.absent}</Badge> : e.percent === null ? <span className="text-ink-muted">—</span> : <span className={cx(pill, scoreTone(e.percent / 100))}>{e.percent}%</span>}
                </li>
              ))}
              {data.foundation.map((f) => (
                <li key={f.group} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 font-medium">
                      <GraduationCap className="size-4 shrink-0 text-ink-muted" aria-hidden />
                      {t.foundation}
                    </span>
                    <span className="block truncate text-xs text-ink-muted">{[f.group, f.at && formatDateTashkent(f.at)].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {f.verdict && <Badge tone={VERDICT[f.verdict]}>{uz.foundation.verdict[f.verdict]}</Badge>}
                    <span className={cx(pill, scoreTone(f.total / 100))}>{f.total}%</span>
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
    </div>
  );
}
