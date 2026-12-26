'use client';

import { uz } from '@edex/shared';
import { RoleShell } from '@/components/shell';

const S = { main: uz.nav.sections.main, fin: uz.nav.sections.finance, coin: uz.nav.sections.coins, face: uz.nav.sections.face, exam: uz.nav.sections.exams };
const nav = [
  { href: '/admin', label: uz.nav.dashboard },
  { href: '/admin/reports', label: uz.nav.reports },
  { href: '/admin/tasks', label: uz.nav.tasks },
  { href: '/admin/leads', label: uz.nav.leads, section: S.main },
  { href: '/admin/students', label: uz.nav.students, section: S.main },
  { href: '/admin/retention', label: uz.nav.retention, section: S.main },
  { href: '/admin/teachers', label: uz.nav.teachers, section: S.main },
  { href: '/admin/assistants', label: uz.nav.assistants, section: S.main },
  { href: '/admin/courses', label: uz.nav.courses, section: S.main },
  { href: '/admin/groups', label: uz.nav.groups, section: S.main },
  { href: '/admin/rooms', label: uz.nav.rooms, section: S.main },
  { href: '/admin/schedule', label: uz.nav.schedule, section: S.main },
  { href: '/admin/holidays', label: uz.nav.holidays, section: S.main },
  { href: '/admin/plan-monitor', label: uz.nav.planMonitor, section: S.main },
  { href: '/admin/discipline', label: uz.nav.discipline, section: S.main },
  { href: '/admin/grade-log', label: uz.nav.gradeLog, section: S.main },
  { href: '/admin/checkins', label: uz.nav.checkins, section: S.main },
  { href: '/admin/chat', label: uz.chat.title, section: S.main },
  { href: '/admin/finance', label: uz.nav.financeReport, section: S.fin },
  { href: '/admin/payments', label: uz.nav.payments, section: S.fin },
  { href: '/admin/charges', label: uz.nav.charges, section: S.fin },
  { href: '/admin/debtors', label: uz.nav.debtors, section: S.fin },
  { href: '/admin/expenses', label: uz.nav.expenses, section: S.fin },
  { href: '/admin/salaries', label: uz.nav.salaries, section: S.fin },
  { href: '/admin/coin-rules', label: uz.coins.rules, section: S.coin },
  { href: '/admin/coin-history', label: uz.coins.transactions, section: S.coin },
  { href: '/admin/shop', label: uz.nav.shop, section: S.coin },
  { href: '/admin/shop-orders', label: uz.shop.orders, section: S.coin },
  { href: '/admin/exams', label: uz.exam.control, section: S.exam },
  { href: '/admin/foundation', label: uz.foundation.results, section: S.exam },
  { href: '/admin/exam-limits', label: uz.exam.limits, section: S.exam },
  { href: '/admin/ai-costs', label: uz.exam.aiCosts, section: S.exam },
  { href: '/admin/ai-limits', label: uz.nav.aiLimits, section: S.exam },
  { href: '/admin/face', label: uz.face.devices, section: S.face },
  { href: '/admin/face-events', label: uz.face.events, section: S.face },
  { href: '/admin/passwords', label: uz.nav.passwords, section: uz.nav.sections.other },
  { href: '/admin/settings', label: uz.settings.title, section: uz.nav.sections.other },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleShell role="ADMIN" nav={nav}>
      {children}
    </RoleShell>
  );
}
