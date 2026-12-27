'use client';

import { ChevronLeft, ChevronRight, ScanFace } from 'lucide-react';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { formatDateTimeTashkent, toQuery, uz, type FaceEventRow, type Paginated } from '@edex/shared';
import { Badge, Button, EmptyState, ErrorText, PageHeader, Select, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';

const t = uz.face;
const TONE = { MARKED: 'green', ALREADY: 'slate', NO_LESSON: 'amber', UNKNOWN: 'red' } as const;

export default function FaceEventsPage() {
  const [result, setResult] = useState('');
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['/admin/face/events', result, page],
    queryFn: () => api.get<Paginated<FaceEventRow>>(`/admin/face/events${toQuery({ result, page, pageSize: 50 })}`),
    placeholderData: keepPreviousData,
    refetchInterval: 15_000,
  });
  const pages = q.data ? Math.max(1, Math.ceil(q.data.total / q.data.pageSize)) : 1;

  return (
    <>
      <PageHeader title={`${t.title}: ${t.events}`} />
      <Select className="mb-3 sm:max-w-56" aria-label={t.result} value={result} onChange={(e) => { setResult(e.target.value); setPage(1); }}>
        <option value="">
          {t.result}: {uz.common.all}
        </option>
        {(Object.keys(t.resultLabel) as (keyof typeof t.resultLabel)[]).map((k) => (
          <option key={k} value={k}>
            {t.resultLabel[k]}
          </option>
        ))}
      </Select>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton />}
      <div className="overflow-x-auto rounded-(--radius-card) bg-white ring-1 ring-sand-200">
        <table className="w-full sm:min-w-[640px] text-left text-sm">
          <thead className="border-b border-sand-200 bg-sand-50 text-xs text-sand-500 uppercase">
            <tr>
              <th className="px-4 py-3 font-medium">{t.time}</th>
              <th className="px-4 py-3 font-medium">{t.person}</th>
              <th className="max-sm:hidden px-4 py-3 font-medium">{t.device}</th>
              <th className="px-4 py-3 font-medium">{t.result}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand-100">
            {q.data?.items.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-3 whitespace-nowrap">{formatDateTimeTashkent(e.occurredAt)}</td>
                <td className="px-4 py-3">{e.student ? fullName(e.student) : <span className="font-mono text-xs">{e.personId}</span>}</td>
                <td className="max-sm:hidden px-4 py-3">
                  {e.device?.name ?? uz.common.none}
                  {e.simulated && <span className="ml-1.5 text-xs text-ink-muted">({t.simulated})</span>}
                </td>
                <td className="px-4 py-3">
                  <Badge tone={TONE[e.result]}>{t.resultLabel[e.result]}</Badge>
                  {e.groups.length > 0 && <span className="ml-1.5 text-xs text-ink-muted">{e.groups.join(', ')}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {q.data?.items.length === 0 && <EmptyState bare small icon={ScanFace} text={uz.common.empty} />}
      </div>
      {q.data && q.data.total > q.data.pageSize && (
        <div className="mt-3 flex justify-end gap-2">
          <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft className="size-4" aria-hidden />
            {uz.common.prev}
          </Button>
          <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            {uz.common.next}
            <ChevronRight className="size-4" aria-hidden />
          </Button>
        </div>
      )}
    </>
  );
}
