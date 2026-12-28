import { adminCan, isDirector, uz, type AdminPermission, type AuthUser } from '@edex/shared';
import type { NavItem } from '@/components/shell';

const S = uz.nav.sections;
/** need — qaysi ruxsat bilan ochiladi (bittasi yetadi); yo'q — hamma admin. Server jadvali: api `services/admin-access.ts` */
export type AdminPage = NavItem & { need?: AdminPermission[] | 'DIRECTOR' };
/** Tartib — menyudagi tartib. Bir bo'lim sahifalari ketma-ket yozilsin: menyuda bitta tugma bo'lib, ichi panelda ochiladi. */
export const ADMIN_PAGES: AdminPage[] = [
  { href: '/admin', label: uz.nav.dashboard },
  { href: '/admin/leads', label: uz.nav.leads, need: ['LEADS'] },
  { href: '/admin/students', label: uz.nav.students, need: ['STUDENTS'] },
  { href: '/admin/groups', label: uz.nav.groups, need: ['STUDY'] },
  { href: '/admin/schedule', label: uz.nav.schedule, need: ['STUDY'] },
  { href: '/admin/teachers', label: uz.nav.teachers, section: S.teachers, need: ['TEACHERS'] },
  { href: '/admin/assistants', label: uz.nav.assistants, section: S.teachers, need: ['TEACHERS'] },
  { href: '/admin/discipline', label: uz.nav.discipline, section: S.teachers, need: ['STUDY'] },
  { href: '/admin/checkins', label: uz.nav.checkins, section: S.teachers, need: ['STUDY'] },
  { href: '/admin/courses', label: uz.nav.courses, section: S.study, need: ['STUDY'] },
  { href: '/admin/plan-monitor', label: uz.nav.planMonitor, section: S.study, need: ['STUDY'] },
  { href: '/admin/grade-log', label: uz.nav.gradeLog, section: S.study, need: ['STUDY'] },
  { href: '/admin/rooms', label: uz.nav.rooms, section: S.study, need: ['STUDY'] },
  { href: '/admin/holidays', label: uz.nav.holidays, section: S.study, need: ['STUDY'] },
  { href: '/admin/exams', label: uz.exam.control, section: S.exams, need: ['EXAMS'] },
  { href: '/admin/foundation', label: uz.foundation.results, section: S.exams, need: ['EXAMS'] },
  { href: '/admin/exam-limits', label: uz.exam.limits, section: S.exams, need: 'DIRECTOR' },
  { href: '/admin/payments', label: uz.nav.payments, section: S.finance, need: ['PAYMENTS', 'FINANCE'] },
  { href: '/admin/charges', label: uz.nav.charges, section: S.finance, need: ['PAYMENTS', 'FINANCE'] },
  { href: '/admin/debtors', label: uz.nav.debtors, section: S.finance, need: ['PAYMENTS', 'FINANCE'] },
  { href: '/admin/expenses', label: uz.nav.expenses, section: S.finance, need: ['FINANCE'] },
  { href: '/admin/salaries', label: uz.nav.salaries, section: S.finance, need: ['FINANCE'] },
  { href: '/admin/cash', label: uz.nav.cash, section: S.finance, need: ['FINANCE'] },
  { href: '/admin/finance', label: uz.nav.financeReport, section: S.finance, need: ['FINANCE'] },
  { href: '/admin/coin-rules', label: uz.coins.rules, section: S.coins, need: ['COINS'] },
  { href: '/admin/coin-history', label: uz.coins.transactions, section: S.coins, need: ['COINS'] },
  { href: '/admin/shop', label: uz.nav.shop, section: S.coins, need: ['COINS'] },
  { href: '/admin/shop-orders', label: uz.shop.orders, section: S.coins, need: ['COINS'] },
  { href: '/admin/reports', label: uz.nav.monthReports, section: S.reports, need: ['REPORTS'] },
  { href: '/admin/retention', label: uz.nav.retention, section: S.reports, need: ['STUDENTS'] },
  { href: '/admin/ai-costs', label: uz.exam.aiCosts, section: S.reports, need: 'DIRECTOR' },
  { href: '/admin/tasks', label: uz.nav.tasks, need: ['TASKS'] },
  { href: '/admin/chat', label: uz.chat.title, need: ['CHAT'] },
  { href: '/admin/settings', label: uz.nav.generalSettings, section: S.settings },
  { href: '/admin/staff', label: uz.staff.title, section: S.settings, need: 'DIRECTOR' },
  { href: '/admin/passwords', label: uz.nav.passwords, section: S.settings, need: 'DIRECTOR' },
  { href: '/admin/ai-limits', label: uz.nav.aiLimits, section: S.settings, need: 'DIRECTOR' },
  { href: '/admin/face', label: uz.face.devices, section: S.settings, need: ['FACE'] },
  { href: '/admin/face-events', label: uz.face.events, section: S.settings, need: ['FACE'] },
];

type Viewer = AuthUser | null | undefined;
export const pagesOf = (user: Viewer) => ADMIN_PAGES.filter((p) => !p.need || (p.need === 'DIRECTOR' ? isDirector(user) : adminCan(user, ...p.need)));

/** Admin shu manzilni ocha oladimi (ichki sahifalar ham, ?filtr bilan ham) */
export function canOpen(user: Viewer, href: string) {
  const path = href.split('?')[0];
  // o'quvchi sahifasi to'lov va qarzdorlar ro'yxatidan ham ochiladi
  if (path.startsWith('/admin/students/')) return adminCan(user, 'STUDENTS', 'PAYMENTS', 'FINANCE');
  const under = (p: AdminPage) => path === p.href || (p.href !== '/admin' && path.startsWith(`${p.href}/`));
  return !ADMIN_PAGES.some(under) || pagesOf(user).some(under);
}
