'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ClipboardList, Download } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { currentMonth, formatDateTimeTashkent, toQuery, uz, type MonthControlRow } from '@edex/shared';
import { api, downloadFile } from '@/lib/api';
import { fullName } from '@/lib/options';
import { ExamStatusBadge, pct } from '@/components/exam/status';
import { Badge, Button, cx, EmptyState, ErrorText, Input, PageHeader, Skeleton } from '@/components/ui';

const t = uz.exam;

/** Oylik nazorat: barcha guruhlar, oy tugashiga 3 kun qolganda tuzilmaganlar qizil. Admin faqat ko'radi. */
export default function AdminExamsPage() {
  const [month, setMonth] = useState(currentMonth());
  const [error, setError] = useState<string>();
  const list = useQuery({
    queryKey: ['/admin/exams', month],
    queryFn: () => api.get<MonthControlRow[]>(`/admin/exams${toQuery({ month })}`),
  });
  const overdue = list.data?.filter((r) => r.overdue).length ?? 0;

  return (
    <>
      <PageHeader
        title={t.control}
        actions={
          <Button variant="secondary" onClick={() => downloadFile(`/admin/exams/export${toQuery({ month })}`, `oylik-imtihonlar-${month}.xlsx`).catch((e) => setError(e.message))}>
            <Download className="size-4" aria-hidden />
            {t.exportMonth}
          </Button>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Input type="month" aria-label={t.month} className="sm:max-w-44" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        {overdue > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-alert-50 px-3 py-1 text-sm font-medium text-alert-600">
            <AlertTriangle className="size-4" aria-hidden />
            {`${overdue} · ${t.overdue}`}
          </span>
        )}
      </div>
      <ErrorText>{error ?? list.error?.message}</ErrorText>
      <div className="overflow-x-auto rounded-(--radius-card) bg-white ring-1 ring-sand-200">
        <table className="w-full sm:min-w-[900px] text-left text-sm">
          <thead className="border-b border-sand-200 bg-sand-50 text-xs text-sand-500 uppercase">
            <tr>
              <th className="px-4 py-3 font-medium">{t.group}</th>
              <th className="max-sm:hidden px-4 py-3 font-medium">{t.teacher}</th>
              <th className="max-sm:hidden px-4 py-3 font-medium">{t.type}</th>
              <th className="px-4 py-3 font-medium">{t.state}</th>
              <th className="max-sm:hidden px-4 py-3 font-medium">{t.startsAt}</th>
              <th className="max-sm:hidden px-4 py-3 font-medium">{t.participated}</th>
              <th className="max-sm:hidden px-4 py-3 font-medium">{t.average}</th>
              <th className="max-sm:hidden px-4 py-3 font-medium">{t.unapproved}</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-sand-100">
            {list.data?.map((r) => (
              <tr key={r.id} className={cx(r.overdue ? 'bg-alert-50/60' : 'hover:bg-sand-50')} title={r.overdue ? t.overdue : undefined}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5 font-medium">
                    {r.overdue && <AlertTriangle className="size-4 text-alert-600" aria-label={t.overdue} />}
                    {r.group.name}
                  </div>
                  <div className="text-xs text-sand-500">{r.group.course?.name}</div>
                </td>
                <td className="max-sm:hidden px-4 py-3">{fullName(r.group.teacher)}</td>
                <td className="max-sm:hidden px-4 py-3">{t.kind[r.kind]}</td>
                <td className="px-4 py-3">
                  <ExamStatusBadge status={r.status} />
                </td>
                <td className="max-sm:hidden px-4 py-3 text-ink-muted">{r.startsAt ? formatDateTimeTashkent(r.startsAt) : uz.common.none}</td>
                <td className="max-sm:hidden px-4 py-3">{`${r.participants} / ${r.rosterSize}`}</td>
                <td className="max-sm:hidden px-4 py-3 font-semibold">{pct(r.average)}</td>
                <td className="max-sm:hidden px-4 py-3">{r.unapproved ? <Badge tone="amber">{r.unapproved}</Badge> : uz.common.none}</td>
                <td className="px-4 py-3 text-right">
                  <Link href={`/admin/exams/${r.id}`}>
                    <Button size="sm" variant="secondary">
                      {t.open}
                    </Button>
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {(list.isLoading || list.data?.length === 0) && (
          list.isLoading ? <Skeleton kind="rows" /> : <EmptyState bare small icon={ClipboardList} text={uz.common.empty} />
        )}
      </div>
    </>
  );
}
