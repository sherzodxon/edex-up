'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FilePenLine, MoveRight } from 'lucide-react';
import { useState } from 'react';
import { currentMonth, formatDateOnly, formatDateTimeTashkent, toQuery, uz, type GradeLogRow, type Paginated } from '@edex/shared';
import { Pagination } from '@/components/pagination';
import { Badge, EmptyState, ErrorText, Input, PageHeader, Select, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { fullName, useAll } from '@/lib/options';

const t = uz.gradeLog;
const val = (r: GradeLogRow, v: number | null) => (v === null ? '—' : r.kind === 'HOMEWORK' ? `${v}%` : String(v));

/** Baho tarixi: darsdagi baho va uy vazifasi foizining har o'zgarishi (kim, qachon, eski → yangi). */
export default function GradeLogPage() {
  const [month, setMonth] = useState(currentMonth());
  const [groupId, setGroupId] = useState('');
  const [page, setPage] = useState(1);
  const groups = useAll<{ id: string; name: string }>('/admin/groups');
  const q = useQuery({
    queryKey: ['/admin/grade-log', month, groupId, page],
    queryFn: () => api.get<Paginated<GradeLogRow>>(`/admin/grade-log${toQuery({ month, groupId, page })}`),
    placeholderData: keepPreviousData,
    enabled: !!month,
  });

  return (
    <>
      <PageHeader
        title={t.title}
        actions={
          <div className="flex gap-2">
            <Select className="sm:max-w-52" aria-label={t.group} value={groupId} onChange={(e) => { setGroupId(e.target.value); setPage(1); }}>
              <option value="">{t.allGroups}</option>
              {groups.data?.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
            <Input type="month" className="sm:max-w-44" aria-label={uz.finance.month} value={month} onChange={(e) => { setMonth(e.target.value); setPage(1); }} />
          </div>
        }
      />
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton />}
      {q.data && !q.data.items.length && <EmptyState icon={FilePenLine} text={t.empty} />}
      {!!q.data?.items.length && (
        <div className="overflow-x-auto rounded-(--radius-card) bg-white ring-1 ring-sand-200">
          <table className="w-full text-left text-sm sm:min-w-[820px]">
            <thead className="border-b border-sand-200 bg-sand-50 text-xs text-sand-500 uppercase">
              <tr>
                <th className="px-4 py-3 font-medium">{t.student}</th>
                <th className="max-sm:hidden px-4 py-3 font-medium">{t.what}</th>
                <th className="px-4 py-3 font-medium">{t.change}</th>
                <th className="max-sm:hidden px-4 py-3 font-medium">{t.who}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand-100">
              {q.data.items.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3">
                    <div className="font-medium">{r.student ? fullName(r.student) : '—'}</div>
                    <div className="text-xs text-ink-muted">{r.group?.name ?? '—'}</div>
                  </td>
                  <td className="max-sm:hidden px-4 py-3">
                    {r.kind === 'GRADE' ? t.grade(formatDateOnly(r.date)) : t.homework(r.title ?? '')}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5 font-mono">
                      <span className="text-ink-muted">{val(r, r.from)}</span>
                      <MoveRight className="size-3.5 text-ink-muted" aria-hidden />
                      {r.to === null ? <Badge tone="red">{t.removed}</Badge> : <b>{val(r, r.to)}</b>}
                    </span>
                  </td>
                  <td className="max-sm:hidden px-4 py-3">
                    <div>{r.actor ? fullName(r.actor) : '—'}</div>
                    <div className="font-mono text-xs text-ink-muted">{formatDateTimeTashkent(r.at)}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {q.data && <Pagination page={page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />}
    </>
  );
}
