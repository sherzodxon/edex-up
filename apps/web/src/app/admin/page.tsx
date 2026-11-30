'use client';

import { useQuery } from '@tanstack/react-query';
import { uz, type AdminStats } from '@edex/shared';
import { api } from '@/lib/api';
import { Card, ErrorText, PageHeader } from '@/components/ui';

export default function AdminDashboard() {
  const stats = useQuery({ queryKey: ['/admin/stats'], queryFn: () => api.get<AdminStats>('/admin/stats') });
  const cards = [
    { label: uz.admin.statsStudents, value: stats.data?.students },
    { label: uz.admin.statsActiveStudents, value: stats.data?.activeStudents },
    { label: uz.admin.statsGroups, value: stats.data?.activeGroups },
    { label: uz.admin.statsTeachers, value: stats.data?.teachers },
  ];
  return (
    <>
      <PageHeader title={uz.nav.dashboard} />
      <ErrorText>{stats.error?.message}</ErrorText>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label}>
            <div className="text-sm text-sand-500">{c.label}</div>
            <div className="mt-1 text-3xl font-semibold">{c.value ?? '…'}</div>
          </Card>
        ))}
      </div>
    </>
  );
}
