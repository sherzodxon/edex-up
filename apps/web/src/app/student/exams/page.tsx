'use client';

import { useQuery } from '@tanstack/react-query';
import { ClipboardCheck } from 'lucide-react';
import Link from 'next/link';
import { formatDateTimeTashkent, formatMonth, uz, type ExamSummary } from '@edex/shared';
import { api } from '@/lib/api';
import { ExamStatusBadge, pct } from '@/components/exam/status';
import { Card, EmptyState, ErrorText, PageHeader, Skeleton } from '@/components/ui';

const t = uz.exam;
type Row = ExamSummary & { results: { finalPercent: number | null }[] };

export default function StudentExamsPage() {
  const list = useQuery({ queryKey: ['/student/exams'], queryFn: () => api.get<Row[]>('/student/exams') });
  return (
    <>
      <PageHeader title={t.titles} />
      <ErrorText>{list.error?.message}</ErrorText>
      {list.isLoading && <Skeleton />}
      {list.data?.length === 0 && <EmptyState icon={ClipboardCheck} text={uz.common.empty} />}
      <div className="grid gap-3 sm:grid-cols-2">
        {list.data?.map((e) => (
          <Link key={e.id} href={`/student/exams/${e.id}`} className="block">
            <Card className="h-full space-y-2 hover:ring-brand-500">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-semibold">{e.title || t.title}</div>
                  <div className="text-xs text-sand-500">{`${e.group.name} · ${formatMonth(e.month)}`}</div>
                </div>
                <ExamStatusBadge status={e.status} />
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-ink-muted">{e.startsAt ? formatDateTimeTashkent(e.startsAt) : t.kind[e.kind]}</span>
                {e.status === 'FINISHED' && <span className="font-semibold">{pct(e.results[0]?.finalPercent)}</span>}
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
