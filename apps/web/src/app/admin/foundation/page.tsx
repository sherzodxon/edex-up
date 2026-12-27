'use client';

import { useQuery } from '@tanstack/react-query';
import { Compass, Library } from 'lucide-react';
import Link from 'next/link';
import { formatDateTimeTashkent, uz, type FoundationOverviewRow } from '@edex/shared';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { Badge, Button, EmptyState, ErrorText, PageHeader, Skeleton } from '@/components/ui';

const t = uz.foundation;

/** Foundation guruhlari: test oynasi va xulosalar (o'tdi / shartli / o'tmadi, yo'nalishlar) */
export default function AdminFoundationPage() {
  const q = useQuery({ queryKey: ['/foundation/admin/overview'], queryFn: () => api.get<FoundationOverviewRow[]>('/foundation/admin/overview') });
  return (
    <>
      <PageHeader
        title={t.results}
        actions={
          <Link href="/admin/foundation/bank">
            <Button>
              <Library className="size-4" aria-hidden />
              {t.bankOpen}
            </Button>
          </Link>
        }
      />
      {q.isLoading ? (
        <Skeleton />
      ) : !q.data ? (
        <ErrorText>{q.error?.message}</ErrorText>
      ) : q.data.length === 0 ? (
        <EmptyState icon={Compass} text={uz.common.empty} />
      ) : (
        <div className="overflow-x-auto rounded-(--radius-card) bg-white ring-1 ring-sand-200">
          <table className="w-full text-left text-sm sm:min-w-[900px]">
            <thead className="border-b border-sand-200 bg-sand-50 text-xs text-sand-500 uppercase">
              <tr>
                <th className="px-4 py-3 font-medium">{uz.nav.groups}</th>
                <th className="px-4 py-3 font-medium max-sm:hidden">{t.window}</th>
                <th className="px-4 py-3 text-right font-medium">{t.taken}</th>
                <th className="px-4 py-3 text-right font-medium max-sm:hidden">{t.verdict.PASSED}</th>
                <th className="px-4 py-3 text-right font-medium max-sm:hidden">{t.verdict.CONDITIONAL}</th>
                <th className="px-4 py-3 text-right font-medium max-sm:hidden">{t.verdict.FAILED}</th>
                <th className="px-4 py-3 text-right font-medium max-sm:hidden">{t.section.PROGRAMMING}</th>
                <th className="px-4 py-3 text-right font-medium max-sm:hidden">{t.section.CYBER}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand-100">
              {q.data.map((g) => (
                <tr key={g.id} className="hover:bg-sand-50">
                  <td className="px-4 py-3">
                    <Link href={`/admin/groups/${g.id}`} className="font-medium hover:text-brand-700">
                      {g.name}
                    </Link>
                    <div className="text-xs text-sand-500">{`${g.course?.name ?? ''} · ${fullName(g.teacher)}`}</div>
                  </td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap text-ink-muted max-sm:hidden">
                    {g.exam ? `${formatDateTimeTashkent(g.exam.startsAt)} – ${formatDateTimeTashkent(g.exam.endsAt)}` : <Badge tone="amber">{t.noWindow}</Badge>}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{`${g.taken} / ${g.students}`}</td>
                  <td className="px-4 py-3 text-right tabular-nums max-sm:hidden">{g.passed}</td>
                  <td className="px-4 py-3 text-right tabular-nums max-sm:hidden">{g.conditional}</td>
                  <td className="px-4 py-3 text-right tabular-nums max-sm:hidden">{g.failed}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums max-sm:hidden">{g.programming}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums max-sm:hidden">{g.cyber}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
