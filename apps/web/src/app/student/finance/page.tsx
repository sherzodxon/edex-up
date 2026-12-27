'use client';

import { useQuery } from '@tanstack/react-query';
import { uz, type StudentFinance } from '@edex/shared';
import { StudentFinanceView } from '@/components/finance-views';
import { ErrorText, PageHeader, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';

export default function MyFinance() {
  const q = useQuery({ queryKey: ['/student/finance'], queryFn: () => api.get<StudentFinance>('/student/finance') });
  return (
    <>
      <PageHeader title={uz.nav.myFinance} />
      {q.isLoading && <Skeleton kind="stats" />}
      <ErrorText>{q.error?.message}</ErrorText>
      {q.data && <StudentFinanceView data={q.data} />}
    </>
  );
}
