import { adminCan, isDirector, uz, type AdminPermission, type AuthUser } from '@edex/shared';
import type { NavItem } from '@/components/shell';

const S = { main: uz.nav.sections.main, fin: uz.nav.sections.finance, coin: uz.nav.sections.coins, face: uz.nav.sections.face, exam: uz.nav.sections.exams };
/** need — qaysi ruxsat bilan ochiladi (bittasi yetadi); yo'q — hamma admin. Server jadvali: api `services/admin-access.ts` */
export type AdminPage = NavItem & { need?: AdminPermission[] | 'DIRECTOR' };
export const ADMIN_PAGES: AdminPage[] = [
  { href: '/admin', label: uz.nav.dashboard },
  { href: '/admin/reports', label: uz.nav.reports, need: ['REPORTS'] },
  { href: '/admin/tasks', label: uz.nav.tasks, need: ['TASKS'] },
  { href: '/admin/leads', label: uz.nav.leads, section: S.main, need: ['LEADS'] },
  { href: '/admin/students', label: uz.nav.students, section: S.main, need: ['STUDENTS'] },
  { href: '/admin/retention', label: uz.nav.retention, section: S.main, need: ['STUDENTS'] },
  { href: '/admin/teachers', label: uz.nav.teachers, section: S.main, need: ['TEACHERS'] },
  { href: '/admin/assistants', label: uz.nav.assistants, section: S.main, need: ['TEACHERS'] },
  { href: '/admin/courses', label: uz.nav.courses, section: S.main, need: ['STUDY'] },
  { href: '/admin/groups', label: uz.nav.groups, section: S.main, need: ['STUDY'] },
  { href: '/admin/rooms', label: uz.nav.rooms, section: S.main, need: ['STUDY'] },
  { href: '/admin/schedule', label: uz.nav.schedule, section: S.main, need: ['STUDY'] },
  { href: '/admin/holidays', label: uz.nav.holidays, section: S.main, need: ['STUDY'] },
  { href: '/admin/plan-monitor', label: uz.nav.planMonitor, section: S.main, need: ['STUDY'] },
  { href: '/admin/discipline', label: uz.nav.discipline, section: S.main, need: ['STUDY'] },
  { href: '/admin/grade-log', label: uz.nav.gradeLog, section: S.main, need: ['STUDY'] },
  { href: '/admin/checkins', label: uz.nav.checkins, section: S.main, need: ['STUDY'] },
  { href: '/admin/chat', label: uz.chat.title, section: S.main, need: ['CHAT'] },
  { href: '/admin/finance', label: uz.nav.financeReport, section: S.fin, need: ['FINANCE'] },
  { href: '/admin/payments', label: uz.nav.payments, section: S.fin, need: ['PAYMENTS', 'FINANCE'] },
  { href: '/admin/charges', label: uz.nav.charges, section: S.fin, need: ['PAYMENTS', 'FINANCE'] },
  { href: '/admin/debtors', label: uz.nav.debtors, section: S.fin, need: ['PAYMENTS', 'FINANCE'] },
  { href: '/admin/expenses', label: uz.nav.expenses, section: S.fin, need: ['FINANCE'] },
  { href: '/admin/salaries', label: uz.nav.salaries, section: S.fin, need: ['FINANCE'] },
  { href: '/admin/coin-rules', label: uz.coins.rules, section: S.coin, need: ['COINS'] },
  { href: '/admin/coin-history', label: uz.coins.transactions, section: S.coin, need: ['COINS'] },
  { href: '/admin/shop', label: uz.nav.shop, section: S.coin, need: ['COINS'] },
  { href: '/admin/shop-orders', label: uz.shop.orders, section: S.coin, need: ['COINS'] },
  { href: '/admin/exams', label: uz.exam.control, section: S.exam, need: ['EXAMS'] },
  { href: '/admin/foundation', label: uz.foundation.results, section: S.exam, need: ['EXAMS'] },
  { href: '/admin/exam-limits', label: uz.exam.limits, section: S.exam, need: 'DIRECTOR' },
  { href: '/admin/ai-costs', label: uz.exam.aiCosts, section: S.exam, need: 'DIRECTOR' },
  { href: '/admin/ai-limits', label: uz.nav.aiLimits, section: S.exam, need: 'DIRECTOR' },
  { href: '/admin/face', label: uz.face.devices, section: S.face, need: ['FACE'] },
  { href: '/admin/face-events', label: uz.face.events, section: S.face, need: ['FACE'] },
  { href: '/admin/staff', label: uz.staff.title, section: uz.nav.sections.other, need: 'DIRECTOR' },
  { href: '/admin/passwords', label: uz.nav.passwords, section: uz.nav.sections.other, need: 'DIRECTOR' },
  { href: '/admin/settings', label: uz.settings.title, section: uz.nav.sections.other },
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
