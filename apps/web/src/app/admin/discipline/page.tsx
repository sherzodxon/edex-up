'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, ChevronDown, ChevronUp } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useState } from 'react';
import { currentMonth, formatDateOnly, uz, type DisciplineReport, type PendingKind } from '@edex/shared';
import { Badge, EmptyState, ErrorText, Input, PageHeader, Spinner } from '@/components/ui';
import { api } from '@/lib/api';

const t = uz.discipline;
const KINDS: PendingKind[] = ['ATTENDANCE', 'GRADES', 'HOMEWORK_GIVEN', 'HOMEWORK_CHECK'];

/** Ustozlar intizomi: oy bo'yicha belgilanmagan darslar (davomat, baho, uy vazifasi). */
export default function DisciplinePage() {
  const [month, setMonth] = useState(currentMonth());
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ['/admin/discipline', month],
    queryFn: () => api.get<DisciplineReport>(`/admin/discipline?month=${month}`),
    enabled: !!month,
  });
  const rows = q.data?.teachers ?? [];

  return (
    <>
      <PageHeader
        title={t.title}
        actions={<Input type="month" className="sm:max-w-44" aria-label={uz.finance.month} value={month} onChange={(e) => setMonth(e.target.value)} />}
      />
      <p className="mb-4 text-sm text-ink-muted">{t.hint}</p>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Spinner />}
      {q.data && !rows.length && <EmptyState icon={CalendarCheck} text={t.noLessons} />}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-(--radius-card) bg-white ring-1 ring-sand-200">
          <table className="w-full text-left text-sm sm:min-w-[760px]">
            <thead className="border-b border-sand-200 bg-sand-50 text-xs text-sand-500 uppercase">
              <tr>
                <th className="px-4 py-3 font-medium">{t.teacher}</th>
                <th className="px-4 py-3 text-right font-medium">{t.pending}</th>
                <th className="max-sm:hidden px-4 py-3 text-right font-medium">{t.lessons}</th>
                {KINDS.map((k) => (
                  <th key={k} className="max-sm:hidden px-4 py-3 text-right font-medium">
                    {t.kind[k]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-sand-100">
              {rows.map((r) => {
                const key = r.teacherId ?? '-';
                const isOpen = open === key;
                return (
                  <Fragment key={key}>
                    <tr>
                      <td className="px-4 py-3 font-medium">
                        {r.pending > 0 ? (
                          <button
                            type="button"
                            onClick={() => setOpen(isOpen ? null : key)}
                            aria-expanded={isOpen}
                            className="inline-flex items-center gap-1 text-left hover:text-brand-700"
                          >
                            {r.name}
                            {isOpen ? <ChevronUp className="size-4 shrink-0" aria-hidden /> : <ChevronDown className="size-4 shrink-0" aria-hidden />}
                          </button>
                        ) : (
                          r.name
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {r.pending ? <Badge tone={r.pending / r.lessons > 0.2 ? 'red' : 'amber'}>{r.pending}</Badge> : <Badge tone="green">0</Badge>}
                      </td>
                      <td className="max-sm:hidden px-4 py-3 text-right font-mono">{r.lessons}</td>
                      {KINDS.map((k) => (
                        <td key={k} className="max-sm:hidden px-4 py-3 text-right font-mono text-ink-soft">
                          {r.counts[k] || '—'}
                        </td>
                      ))}
                    </tr>
                    {isOpen && (
                      <tr>
                        <td colSpan={6} className="bg-sand-50 px-4 py-3">
                          <ul className="space-y-2">
                            {r.items.map((i) => (
                              <li key={`${i.groupId}|${i.date}`} className="flex flex-wrap items-center gap-2 text-sm">
                                <span className="font-mono text-ink-soft">
                                  {formatDateOnly(i.date)} {i.startTime}
                                </span>
                                <Link href={`/admin/groups/${i.groupId}`} className="font-medium text-brand-700 hover:underline">
                                  {i.groupName}
                                </Link>
                                {i.missing.map((m) => (
                                  <Badge key={m} tone="amber">
                                    {t.kind[m]}
                                  </Badge>
                                ))}
                              </li>
                            ))}
                          </ul>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
