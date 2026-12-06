'use client';

import { useQuery } from '@tanstack/react-query';
import { BookOpen, CalendarCheck, GraduationCap, Lightbulb, Trophy, UserCheck, Users, UsersRound, type LucideIcon } from 'lucide-react';
import { formatMonth, formatSum, uz, type AdminStats } from '@edex/shared';
import { api } from '@/lib/api';
import { Card, cx, EmptyState, ErrorText, PageHeader, Spinner } from '@/components/ui';

const t = uz.admin;
const pct = (x: number) => Math.round(x * 100);
const short = (n: number) => (n >= 1e6 ? `${Math.round(n / 1e5) / 10} mln` : n >= 1e3 ? `${Math.round(n / 1e3)} ming` : String(n));

function Tile({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: React.ReactNode }) {
  return (
    <Card className="flex items-center gap-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <div className="text-sm text-sand-500">{label}</div>
        <div className="font-mono text-2xl font-semibold tabular-nums">{value}</div>
      </div>
    </Card>
  );
}

function Section({ title, hint, children, className }: { title: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <Card className={cx('space-y-4', className)}>
      <div>
        <h2 className="text-lg">{title}</h2>
        {hint && <p className="text-xs text-ink-muted">{hint}</p>}
      </div>
      {children}
    </Card>
  );
}

/** Ustunli diagramma: bitta qator (to'lovlar), qiymat — hover'da va oxirgi ustunda. */
function PaymentsChart({ data }: { data: AdminStats['payments'] }) {
  const max = Math.max(1, ...data.map((d) => d.sum));
  return (
    <div className="flex h-56 items-end gap-3">
      {data.map((d, i) => {
        const last = i === data.length - 1;
        return (
          <div key={d.month} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2" title={`${formatMonth(d.month)}: ${formatSum(d.sum)}`}>
            <span className={cx('font-mono text-xs tabular-nums', last ? 'font-semibold text-ink' : 'text-ink-muted opacity-0 group-hover:opacity-100')}>
              {short(d.sum)}
            </span>
            <div
              className={cx('w-full max-w-14 rounded-t-md transition-colors', last ? 'bg-brand-600' : 'bg-brand-300 group-hover:bg-brand-500')}
              style={{ height: `${Math.max(2, (d.sum / max) * 100)}%` }}
            />
            <span className="truncate text-xs text-ink-muted">{formatMonth(d.month).split(' ')[0]}</span>
          </div>
        );
      })}
    </div>
  );
}

function HBars({ rows }: { rows: { label: string; sub?: string; value: number; display: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label} title={`${r.label}: ${r.display}`}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
            <span className="truncate font-medium">
              {r.label}
              {r.sub && <span className="ml-2 text-xs font-normal text-ink-muted">{r.sub}</span>}
            </span>
            <span className="shrink-0 font-mono text-xs tabular-nums text-ink-soft">{r.display}</span>
          </div>
          <div className="h-2 rounded-full bg-sand-100">
            <div className="h-2 rounded-full bg-brand-600" style={{ width: `${Math.max(1, (r.value / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

const STATUS_TONE = { ACTIVE: 'bg-brand-600', FROZEN: 'bg-amber-500', LEFT: 'bg-sand-400' } as const;

function StatusBar({ s }: { s: AdminStats['byStatus'] }) {
  const keys = ['ACTIVE', 'FROZEN', 'LEFT'] as const;
  const total = keys.reduce((a, k) => a + s[k], 0);
  if (!total) return <EmptyState bare small icon={Users} text={t.dashNoData} />;
  return (
    <div className="space-y-3">
      <div className="flex h-4 gap-0.5 overflow-hidden rounded-full">
        {keys.map((k) => s[k] > 0 && <div key={k} className={STATUS_TONE[k]} style={{ width: `${(s[k] / total) * 100}%` }} title={`${uz.studentStatus[k]}: ${s[k]}`} />)}
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {keys.map((k) => (
          <li key={k} className="flex items-center gap-2">
            <span className={cx('size-2.5 rounded-full', STATUS_TONE[k])} aria-hidden />
            {uz.studentStatus[k]}
            <span className="font-mono tabular-nums text-ink-muted">
              {s[k]} · {Math.round((s[k] / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function insights(d: AdminStats): string[] {
  const out: string[] = [];
  const [prev, cur] = d.payments.slice(-2).map((p) => p.sum);
  if (prev > 0 && cur !== prev) {
    const change = Math.round((Math.abs(cur - prev) / prev) * 100);
    out.push(cur > prev ? t.insPaymentsUp(change) : t.insPaymentsDown(change));
  }
  if (d.attendanceRate !== null) out.push(d.attendanceRate < 0.8 ? t.insAttendanceLow(pct(d.attendanceRate)) : t.insAttendanceOk(pct(d.attendanceRate)));
  if (d.byStatus.FROZEN > 0) out.push(t.insFrozen(d.byStatus.FROZEN));
  if (d.byCourse[0]?.students) out.push(t.insTopCourse(d.byCourse[0].name, d.byCourse[0].students));
  if (d.teacherTop[0]) out.push(t.insBestTeacher(d.teacherTop[0].name, d.teacherTop[0].score));
  return out;
}

export default function AdminDashboard() {
  const stats = useQuery({ queryKey: ['/admin/stats'], queryFn: () => api.get<AdminStats>('/admin/stats') });
  const d = stats.data;
  return (
    <>
      <PageHeader title={uz.nav.dashboard} />
      <ErrorText>{stats.error?.message}</ErrorText>
      {stats.isLoading && <Spinner />}
      {d && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Tile icon={Users} label={t.statsStudents} value={d.students} />
            <Tile icon={UserCheck} label={t.statsActiveStudents} value={d.activeStudents} />
            <Tile icon={UsersRound} label={t.statsGroups} value={d.activeGroups} />
            <Tile icon={GraduationCap} label={t.statsTeachers} value={d.teachers} />
            <Tile icon={CalendarCheck} label={t.statsAttendance} value={d.attendanceRate === null ? uz.common.none : `${pct(d.attendanceRate)}%`} />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Section title={t.dashPayments} className="xl:col-span-2">
              <PaymentsChart data={d.payments} />
            </Section>
            <Section title={t.dashInsights}>
              <ul className="space-y-2.5">
                {insights(d).map((s) => (
                  <li key={s} className="flex gap-2.5 text-sm">
                    <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
                    {s}
                  </li>
                ))}
              </ul>
            </Section>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Section title={t.dashByCourse}>
              {d.byCourse.length ? (
                <HBars rows={d.byCourse.map((c) => ({ label: c.name, sub: t.dashGroups(c.groups), value: c.students, display: t.dashStudentsN(c.students) }))} />
              ) : (
                <EmptyState bare small icon={BookOpen} text={t.dashNoData} />
              )}
            </Section>
            <Section title={t.dashTeacherTop} hint={t.dashTeacherTopHint}>
              {d.teacherTop.length ? (
                <ol className="space-y-3">
                  {d.teacherTop.map((r) => (
                    <li key={r.id} className="flex items-center gap-3">
                      <span className={cx('grid size-8 shrink-0 place-items-center rounded-xl font-mono text-sm font-semibold', r.rank === 1 ? 'bg-amber-100 text-amber-700' : 'bg-sand-100 text-ink-muted')}>
                        {r.rank === 1 ? <Trophy className="size-4" aria-label="1" /> : r.rank}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex justify-between gap-2 text-sm">
                          <span className="truncate font-medium">{r.name}</span>
                          <span className="font-mono tabular-nums">{r.score}</span>
                        </div>
                        <div className="h-2 rounded-full bg-sand-100">
                          <div className="h-2 rounded-full bg-brand-600" style={{ width: `${r.score * 10}%` }} />
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <EmptyState icon={Trophy} text={t.dashNoData} />
              )}
            </Section>
          </div>

          <Section title={t.dashByStatus}>
            <StatusBar s={d.byStatus} />
          </Section>
        </div>
      )}
    </>
  );
}
