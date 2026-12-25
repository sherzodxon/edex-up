'use client';

import { uz } from '@edex/shared';
import { RoleShell } from '@/components/shell';

const nav = [
  { href: '/student', label: uz.nav.dashboard },
  { href: '/student/exams', label: uz.exam.titles },
  { href: '/student/finance', label: uz.nav.myFinance },
  { href: '/student/coins', label: uz.nav.myCoins },
  { href: '/student/chat', label: uz.chat.title },
  { href: '/student/profile', label: uz.profile.title },
];

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleShell role="STUDENT" nav={nav}>
      {children}
    </RoleShell>
  );
}
