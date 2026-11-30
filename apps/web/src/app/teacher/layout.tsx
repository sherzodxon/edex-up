'use client';

import { uz } from '@edex/shared';
import { RoleShell } from '@/components/shell';

const nav = [
  { href: '/teacher', label: uz.nav.myGroups },
  { href: '/teacher/exams', label: uz.exam.titles },
  { href: '/teacher/bank', label: uz.exam.bank },
  { href: '/teacher/salary', label: uz.nav.mySalary },
  { href: '/teacher/chat', label: uz.chat.title },
  { href: '/teacher/profile', label: uz.profile.title },
];

export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleShell role="TEACHER" nav={nav}>
      {children}
    </RoleShell>
  );
}
