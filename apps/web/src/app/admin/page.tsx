'use client';

import { useQuery } from '@tanstack/react-query';
import { BookOpen, CalendarCheck, GraduationCap, Lightbulb, Trophy, UserCheck, Users, UsersRound } from 'lucide-react';
import { uz, type AdminStats } from '@edex/shared';
import { InstallCard } from '@/components/install-card';
import { AttendanceGauge, CourseBars, PaymentsChart, StatusDonut } from '@/components/charts';
import { shareTone, StatCard } from '@/components/stat-card';
import { api } from '@/lib/api';
import { Card, cx, EmptyState, ErrorText, PageHeader, Spinner } from '@/components/ui';

const t = uz.admin;
const pct = (x: number) => Math.round(x * 100);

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
      <InstallCard banner />
      <PageHeader title={uz.nav.dashboard} />
      <ErrorText>{stats.error?.message}</ErrorText>
      {stats.isLoading && <Spinner />}
      {d && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
            <StatCard icon={Users} label={t.statsStudents} value={d.students} tone="indigo" hint={uz.stat.inactive(d.byStatus.FROZEN, d.byStatus.LEFT)} />
            <StatCard
              icon={UserCheck}
              label={t.statsActiveStudents}
              value={d.activeStudents}
              share={d.students ? d.activeStudents / d.students : 0}
              hint={uz.stat.share(d.students ? pct(d.activeStudents / d.students) : 0)}
            />
            <StatCard
              icon={UsersRound}
              label={t.statsGroups}
              value={d.activeGroups}
              tone="indigo"
              hint={d.activeGroups > 0 && uz.stat.perGroup(Math.round(d.byCourse.reduce((n, x) => n + x.students, 0) / d.activeGroups))}
            />
            <StatCard icon={GraduationCap} label={t.statsTeachers} value={d.teachers} tone="amber" hint={d.teacherTop[0] && uz.stat.bestRating(d.teacherTop[0].score)} />
            <StatCard
              className="max-xl:col-span-2"
              icon={CalendarCheck}
              label={t.statsAttendance}
              value={d.attendanceRate === null ? uz.common.none : `${pct(d.attendanceRate)}%`}
              tone={d.attendanceRate === null ? 'brand' : shareTone(d.attendanceRate)}
              share={d.attendanceRate}
            />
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
                <CourseBars data={d.byCourse} />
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
                <EmptyState bare small icon={Trophy} text={t.dashNoData} />
              )}
            </Section>
          </div>

          <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
            <Section title={t.dashByStatus}>
              {d.byStatus.ACTIVE + d.byStatus.FROZEN + d.byStatus.LEFT ? <StatusDonut s={d.byStatus} /> : <EmptyState bare small icon={Users} text={t.dashNoData} />}
            </Section>
            <Section title={t.statsAttendance}>
              <AttendanceGauge rate={d.attendanceRate} />
            </Section>
          </div>
        </div>
      )}
    </>
  );
}
