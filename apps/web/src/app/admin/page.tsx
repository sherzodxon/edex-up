'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Banknote,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  ClipboardList,
  DoorOpen,
  Funnel,
  GraduationCap,
  HandCoins,
  HeartPulse,
  Handshake,
  Receipt,
  ShoppingBag,
  SquareCheckBig,
  TrendingDown,
  TrendingUp,
  Trophy,
  TriangleAlert,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  UsersRound,
  UserX,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import {
  adminCan,
  formatDateOnly,
  formatMonth,
  formatSum,
  PERIOD_PRESETS,
  periodDays,
  presetPeriod,
  todayTashkent,
  uz,
  type AdminStats,
  type Period,
  type PeriodPreset,
  type StatPeopleKind,
} from '@edex/shared';
import { CashFlowChart, CourseBars, StatusDonut } from '@/components/charts';
import { PeopleModal } from '@/components/dashboard/people-modal';
import { InstallCard } from '@/components/install-card';
import { PlanCards } from '@/components/reports/plan';
import { iconFor } from '@/components/shell';
import { MyTasks } from '@/components/staff-tasks';
import { shareTone, StatCard } from '@/components/stat-card';
import { Card, cx, EmptyState, ErrorText, Input, PageHeader, Skeleton } from '@/components/ui';
import { canOpen, pagesOf } from '@/lib/admin-pages';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const t = uz.dash;
const pct = (x: number) => Math.round(x * 100);
const show = (p: Period) => (p.from === p.to ? formatDateOnly(p.from) : `${formatDateOnly(p.from)} – ${formatDateOnly(p.to)}`);

/** Moliya kartalari yarim ustunda: uzun summa ikki qatorga bo'linmasin */
const money = (n: number) => <span className="text-base whitespace-nowrap sm:text-xl xl:text-lg 2xl:text-2xl">{formatSum(n)}</span>;

function Panel({ title, hint, children, className }: { title: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <Card className={cx('flex min-w-0 flex-col gap-4', className)}>
      <div>
        <h2 className="text-lg">{title}</h2>
        {hint && <p className="text-xs text-ink-muted">{hint}</p>}
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </Card>
  );
}

function Row({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-lg">{title}</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>
    </section>
  );
}

/** Hozir qilinishi kerak ishlar; hech narsa bo'lmasa ko'rinmaydi. */
function Attention({ d, onNoGroup }: { d: AdminStats; onNoGroup: () => void }) {
  const { user } = useAuth();
  const a = d.attention;
  const all: { icon: LucideIcon; text: string; href?: string; onClick?: () => void }[] = [];
  if (a.trialsToday) all.push({ icon: CalendarClock, text: t.trialsToday(a.trialsToday), href: '/admin/leads' });
  if (a.pendingMembers) all.push({ icon: UserCheck, text: t.pendingMembers(a.pendingMembers), href: '/admin/students?member=PENDING' });
  if (a.chargesMissing) all.push({ icon: Receipt, text: t.chargesMissing, href: '/admin/charges' });
  if (a.pendingLessons) all.push({ icon: ClipboardList, text: t.pendingLessons(a.pendingLessons), href: '/admin/discipline' });
  if (a.atRisk) all.push({ icon: HeartPulse, text: t.atRisk(a.atRisk), href: '/admin/retention' });
  if (a.promisesDue) all.push({ icon: Wallet, text: t.promisesDue(a.promisesDue), href: '/admin/debtors?filter=due' });
  if (a.overdueTasks) all.push({ icon: SquareCheckBig, text: t.overdueTasks(a.overdueTasks), href: '/admin/tasks' });
  if (a.staleLeads) all.push({ icon: Funnel, text: t.staleLeads(a.staleLeads), href: '/admin/leads' });
  if (d.students.noGroup) all.push({ icon: UserX, text: t.noGroup(d.students.noGroup), onClick: onNoGroup });
  if (a.pendingOrders) all.push({ icon: ShoppingBag, text: t.pendingOrders(a.pendingOrders), href: '/admin/shop-orders' });
  const items = all.filter((x) => !x.href || canOpen(user, x.href));
  if (!items.length) return null;
  const cls = 'flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-left text-sm font-medium ring-1 ring-amber-200 transition hover:ring-amber-500';
  return (
    <section className="rounded-(--radius-card) bg-amber-50 p-4 ring-1 ring-amber-200">
      <h2 className="mb-3 flex items-center gap-2 text-base">
        <TriangleAlert className="size-4.5 text-amber-600" aria-hidden />
        {t.attention}
      </h2>
      <ul className="flex flex-wrap gap-2">
        {items.map(({ icon: Icon, text, href, onClick }) => {
          const body = (
            <>
              <Icon className="size-4 shrink-0 text-amber-700" aria-hidden />
              {text}
            </>
          );
          return (
            <li key={text} className="max-sm:w-full">
              {href ? (
                <Link href={href} className={cls}>
                  {body}
                </Link>
              ) : (
                <button type="button" onClick={onClick} className={cx(cls, 'max-sm:w-full')}>
                  {body}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Hisobotlarga ruxsati yo'q xodim: raqamlar o'rniga o'z vazifalari va bo'limlari. */
function StaffHome() {
  const { user } = useAuth();
  const pages = pagesOf(user).filter((p) => p.href !== '/admin');
  return (
    <>
      <InstallCard banner />
      <PageHeader title={uz.staff.hello(user?.firstName ?? '')} />
      <MyTasks />
      <h2 className="mb-2 text-lg">{uz.staff.sections}</h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {pages.map((p) => {
          const Icon = iconFor(p.href);
          return (
            <li key={p.href}>
              <Link href={p.href} className="flex h-full min-h-14 items-center gap-3 rounded-(--radius-card) bg-white p-3 text-sm font-medium ring-1 ring-sand-200 transition hover:ring-brand-500 sm:p-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 max-sm:size-8">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 break-words">{p.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export default function AdminHome() {
  const { user } = useAuth();
  return adminCan(user, 'REPORTS') ? <AdminDashboard /> : <StaffHome />;
}

function AdminDashboard() {
  const { user } = useAuth();
  const [preset, setPreset] = useState<PeriodPreset>('MONTH');
  const [range, setRange] = useState<Period>(() => presetPeriod('MONTH', todayTashkent()));
  const [people, setPeople] = useState<StatPeopleKind | null>(null);
  const period = preset === 'RANGE' ? range : presetPeriod(preset, todayTashkent());
  const days = periodDays(period);
  const valid = days >= 1 && days <= 366;
  const stats = useQuery({
    queryKey: ['/admin/stats', period],
    queryFn: () => api.get<AdminStats>(`/admin/stats?from=${period.from}&to=${period.to}`),
    enabled: valid,
    placeholderData: keepPreviousData,
  });
  const d = stats.data;

  return (
    <>
      <InstallCard banner />
      <PageHeader
        title={uz.nav.dashboard}
        actions={
          <div role="tablist" aria-label={t.period} className="flex gap-1 rounded-xl bg-sand-100 p-1">
            {PERIOD_PRESETS.map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={preset === k}
                onClick={() => {
                  if (k === 'RANGE') setRange(period);
                  setPreset(k);
                }}
                className={cx('rounded-lg px-3 py-1.5 text-sm font-medium transition', preset === k ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink')}
              >
                {t.presets[k]}
              </button>
            ))}
          </div>
        }
      />
      {preset === 'RANGE' && (
        <div className="mb-3 grid grid-cols-2 gap-2 sm:max-w-md">
          <Input type="date" aria-label={t.from} value={range.from} max={todayTashkent()} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })} />
          <Input type="date" aria-label={t.to} value={range.to} max={todayTashkent()} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })} />
        </div>
      )}
      {!adminCan(user, 'TASKS') && <MyTasks />}
      <ErrorText>{valid ? stats.error?.message : t.badRange}</ErrorText>
      {stats.isLoading && <Skeleton kind="stats" />}
      {d && valid && (
        <div className={cx('space-y-6 transition-opacity', stats.isPlaceholderData && 'opacity-60')} aria-busy={stats.isPlaceholderData}>
          <p className="-mt-2 text-sm text-ink-muted">{t.compared(show(d.period), show(d.previous))}</p>
          <Attention d={d} onNoGroup={() => setPeople('NO_GROUP')} />
          {(d.plan.income.plan !== null || d.plan.newStudents.plan !== null) && (
            <section>
              <h2 className="mb-2 text-lg">{uz.monthPlan.homeTitle}</h2>
              <PlanCards row={d.plan} href="/admin/reports?tab=plan" />
            </section>
          )}
          <Dashboard d={d} onPeople={setPeople} />
        </div>
      )}
      {people && <PeopleModal kind={people} period={period} onClose={() => setPeople(null)} />}
    </>
  );
}

function Dashboard({ d, onPeople }: { d: AdminStats; onPeople: (k: StatPeopleKind) => void }) {
  const { user } = useAuth();
  /** ochilmaydigan bo'limga havola qo'yilmaydi */
  const to = (href: string) => (canOpen(user, href) ? href : undefined);
  const month = d.period.to.slice(0, 7);
  const profit = { value: d.income.value - d.expenses.value - d.payouts.value, prev: d.income.prev - d.expenses.prev - d.payouts.prev };
  const closed = d.won.value + d.lost.value;
  const { value: rate, prev: prevRate } = d.attendance;
  const { capacity, seated } = d.groups;
  const fill = capacity ? seated / capacity : null;
  return (
    <>
      <Row title={t.students}>
        <StatCard
          icon={UserCheck}
          label={t.activeStudents}
          value={d.students.active}
          share={d.students.total ? d.students.active / d.students.total : 0}
          hint={t.activeHint(d.students.frozen, d.students.left)}
          href={to('/admin/students?status=ACTIVE')}
        />
        <StatCard icon={UserPlus} label={t.newStudents} value={d.newStudents.value} tone="indigo" delta={d.newStudents} onClick={() => onPeople('NEW')} />
        <StatCard icon={Banknote} label={t.firstPayments} value={d.firstPayments.value} delta={d.firstPayments} onClick={() => onPeople('FIRST_PAID')} />
        <StatCard icon={UserMinus} label={t.leftStudents} value={d.leftStudents.value} tone="alert" delta={{ ...d.leftStudents, down: true }} onClick={() => onPeople('LEFT')} />
      </Row>

      <Row title={t.sales}>
        <StatCard icon={Funnel} label={t.leads} value={d.leads.value} tone="indigo" delta={d.leads} href={to('/admin/leads')} />
        <StatCard icon={CalendarClock} label={t.trials} value={d.trials.value} tone="amber" delta={d.trials} href={to('/admin/leads')} />
        <StatCard icon={Handshake} label={t.won} value={d.won.value} delta={d.won} share={closed ? d.won.value / closed : null} hint={closed > 0 && t.wonHint(pct(d.won.value / closed))} href={to('/admin/leads?tab=WON')} />
        <StatCard icon={UserX} label={t.lost} value={d.lost.value} tone="alert" delta={{ ...d.lost, down: true }} hint={d.lostStage && t.lostHint(d.lostStage.name, d.lostStage.count)} href={to('/admin/leads?tab=LOST')} />
      </Row>

      <Row title={t.study}>
        <StatCard
          icon={CalendarCheck}
          label={t.attendance}
          value={rate === null ? uz.common.none : `${pct(rate)}%`}
          tone={rate === null ? 'brand' : shareTone(rate)}
          share={rate}
          delta={rate === null || prevRate === null ? undefined : { value: pct(rate), prev: pct(prevRate), points: true, format: (n) => `${n}%` }}
          onClick={() => onPeople('ABSENT')}
        />
        <StatCard icon={UsersRound} label={t.groups} value={d.groups.count} tone="indigo" hint={d.groups.count > 0 && t.groupsHint(Math.round(d.groups.students / d.groups.count))} href={to('/admin/groups?status=ACTIVE')} />
        <StatCard
          icon={DoorOpen}
          label={t.fill}
          value={fill === null ? uz.common.none : `${pct(fill)}%`}
          tone={fill === null ? 'brand' : shareTone(fill)}
          share={fill}
          hint={fill === null ? t.fillNone : seated > capacity ? t.fillOver(seated - capacity) : t.fillHint(capacity - seated)}
          href={to('/admin/groups?status=ACTIVE')}
        />
        <StatCard icon={GraduationCap} label={t.teachers} value={d.teachers} tone="amber" hint={d.teacherTop[0] && uz.stat.bestRating(d.teacherTop[0].score)} href={to('/admin/teachers')} />
      </Row>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Panel title={uz.admin.dashByCourse}>{d.byCourse.length ? <CourseBars data={d.byCourse} /> : <EmptyState bare small icon={BookOpen} text={uz.admin.dashNoData} />}</Panel>
        <Panel title={uz.admin.dashTeacherTop(formatMonth(month))} hint={uz.admin.dashTeacherTopHint}>
          {d.teacherTop.length ? <TeacherTop rows={d.teacherTop} /> : <EmptyState bare small icon={Trophy} text={uz.admin.dashNoData} />}
        </Panel>
        <Panel title={uz.admin.dashByStatus} className="lg:max-xl:col-span-2">
          {d.students.total ? (
            <StatusDonut s={{ ACTIVE: d.students.total - d.students.frozen - d.students.left, FROZEN: d.students.frozen, LEFT: d.students.left }} />
          ) : (
            <EmptyState bare small icon={Users} text={uz.admin.dashNoData} />
          )}
        </Panel>
      </div>

      <section className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <h2 className="-mb-1 text-lg xl:col-span-2">{t.finance}</h2>
        <div className="grid grid-cols-2 gap-3">
          <StatCard
            hero
            className="col-span-2"
            icon={profit.value < 0 ? TrendingDown : TrendingUp}
            label={t.profit}
            value={<span className="text-2xl sm:text-4xl">{formatSum(profit.value)}</span>}
            tone={profit.value < 0 ? 'alert' : 'brand'}
            delta={{ ...profit, format: formatSum }}
            bars={d.months.slice(-6).map((m) => m.income - m.outflow)}
            href={to('/admin/finance')}
          />
          <StatCard icon={Banknote} label={t.income} value={money(d.income.value)} delta={{ ...d.income, format: formatSum }} href={to(`/admin/payments?month=${month}`)} />
          <StatCard icon={Receipt} label={t.expenses} value={money(d.expenses.value)} tone="amber" delta={{ ...d.expenses, down: true, format: formatSum }} href={to(`/admin/expenses?month=${month}`)} />
          <StatCard icon={HandCoins} label={t.payouts} value={money(d.payouts.value)} tone="indigo" delta={{ ...d.payouts, down: true, format: formatSum }} href={to('/admin/salaries')} />
          <StatCard icon={Wallet} label={t.debt} value={money(d.debt.total)} tone={d.debt.total ? 'alert' : 'brand'} hint={t.debtors(d.debt.count)} href={to('/admin/debtors')} />
        </div>
        <Panel title={t.flow}>
          <CashFlowChart data={d.months} />
        </Panel>
      </section>
    </>
  );
}

function TeacherTop({ rows }: { rows: AdminStats['teacherTop'] }) {
  return (
    <ol className="space-y-3">
      {rows.map((r) => (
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
  );
}
