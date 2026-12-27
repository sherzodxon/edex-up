'use client';

import { useQuery } from '@tanstack/react-query';
import { ClipboardCheck, Library } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { currentMonth, formatDateTimeTashkent, toQuery, uz, type ExamSummary } from '@edex/shared';
import { api } from '@/lib/api';
import { ExamStatusBadge } from '@/components/exam/status';
import { Button, Card, EmptyState, ErrorText, Input, PageHeader, Skeleton } from '@/components/ui';

const t = uz.exam;

export default function TeacherExamsPage() {
  const [month, setMonth] = useState(currentMonth());
  const list = useQuery({
    queryKey: ['/teacher/exams', month],
    queryFn: () => api.get<ExamSummary[]>(`/teacher/exams${toQuery({ month })}`),
  });

  return (
    <>
      <PageHeader
        title={t.titles}
        actions={
          <Link href="/teacher/bank">
            <Button variant="secondary"><Library className="size-4" aria-hidden />{t.bank}</Button>
          </Link>
        }
      />
      <Input type="month" aria-label={t.month} className="mb-4 sm:max-w-44" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
      <ErrorText>{list.error?.message}</ErrorText>
      {list.isLoading && <Skeleton />}
      {list.data?.length === 0 && <EmptyState icon={ClipboardCheck} text={t.noSlots} />}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.data?.map((e) => (
          <Link key={e.id} href={`/teacher/exams/${e.id}`} className="block transition-transform active:scale-[0.99]">
            <Card className="h-full space-y-2 hover:ring-brand-500">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-semibold">{e.group.name}</div>
                  <div className="truncate text-xs text-sand-500">{e.group.course?.name}</div>
                </div>
                <ExamStatusBadge status={e.status} />
              </div>
              <div className="text-sm text-ink-muted">{e.title || t.kind[e.kind]}</div>
              <div className="text-xs text-sand-500">{e.startsAt ? formatDateTimeTashkent(e.startsAt) : t.needTimes}</div>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
