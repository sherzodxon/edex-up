'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { currentMonth, uz, type SalaryRow } from '@edex/shared';
import { SalaryCard } from '@/components/finance-views';
import { ErrorText, Input, PageHeader, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';

export default function MySalary() {
  const [month, setMonth] = useState(currentMonth());
  const q = useQuery({
    queryKey: ['/teacher/salary', month],
    queryFn: () => api.get<SalaryRow | null>(`/teacher/salary?month=${month}`),
    enabled: !!month,
  });
  return (
    <>
      <PageHeader
        title={uz.nav.mySalary}
        actions={<Input type="month" aria-label={uz.finance.month} className="w-44" value={month} onChange={(e) => setMonth(e.target.value)} />}
      />
      <p className="mb-4 text-sm text-ink-muted">{uz.finance.salaryNote}</p>
      {q.isLoading && <Skeleton kind="stats" />}
      <ErrorText>{q.error?.message}</ErrorText>
      <div className="max-w-md">{q.data && <SalaryCard row={q.data} />}</div>
    </>
  );
}
