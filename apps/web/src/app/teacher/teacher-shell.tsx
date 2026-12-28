'use client';

import { useQuery } from '@tanstack/react-query';
import { canDo, uz, type GroupDetail } from '@edex/shared';
import { RoleShell } from '@/components/shell';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  // «Foundation savollari» — faqat Foundation guruhi bor ustozga
  const groups = useQuery({ queryKey: ['/teacher/groups'], queryFn: () => api.get<Omit<GroupDetail, 'students'>[]>('/teacher/groups'), enabled: user?.role === 'TEACHER' });
  const foundation = !!groups.data?.some((g) => g.course?.isFoundation);
  // yordamchi ustoz — ruxsati yo'q bo'limlar menyuda ko'rinmaydi
  const nav = [
    { href: '/teacher', label: uz.nav.myGroups },
    { href: '/teacher/schedule', label: uz.nav.schedule },
    ...(canDo(user, 'EXAMS')
      ? [
          { href: '/teacher/exams', label: uz.exam.titles },
          { href: '/teacher/bank', label: uz.exam.bank },
          ...(foundation ? [{ href: '/teacher/foundation', label: uz.foundation.bank }] : []),
        ]
      : []),
    { href: '/teacher/salary', label: uz.nav.mySalary },
    { href: '/teacher/chat', label: uz.chat.title },
    { href: '/teacher/profile', label: uz.profile.title },
  ];
  return (
    <RoleShell role="TEACHER" nav={nav}>
      {children}
    </RoleShell>
  );
}
