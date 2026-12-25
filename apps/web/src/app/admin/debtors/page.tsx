'use client';

import { useQuery } from '@tanstack/react-query';
import { Users, Wallet } from 'lucide-react';
import Link from 'next/link';
import { formatPhone, formatSum, uz, type DebtorRow } from '@edex/shared';
import { StatCard } from '@/components/stat-card';
import { ErrorText, PageHeader, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';

const t = uz.finance;

export default function DebtorsPage() {
  const debtors = useQuery({ queryKey: ['/admin/finance/debtors'], queryFn: () => api.get<DebtorRow[]>('/admin/finance/debtors') });
  const total = (debtors.data ?? []).reduce((s, d) => s - d.balance, 0);

  return (
    <>
      <PageHeader title={uz.nav.debtors} />
      <ErrorText>{debtors.error?.message}</ErrorText>
      {debtors.data && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:max-w-2xl">
          <StatCard icon={Users} label={t.debtorsCount} value={debtors.data.length} tone="amber" />
          <StatCard icon={Wallet} label={t.totalDebt} value={formatSum(total)} tone="alert" />
        </div>
      )}
      <div className="overflow-x-auto rounded-(--radius-card) bg-white ring-1 ring-sand-200">
        <table className="w-full sm:min-w-[560px] text-left text-sm">
          <thead className="border-b border-sand-200 bg-sand-50 text-xs text-sand-500 uppercase">
            <tr>
              <th className="px-4 py-3 font-medium">{t.student}</th>
              <th className="max-sm:hidden px-4 py-3 font-medium">{uz.fields.phone}</th>
              <th className="max-sm:hidden px-4 py-3 text-right font-medium">{t.charged}</th>
              <th className="max-sm:hidden px-4 py-3 text-right font-medium">{t.paid}</th>
              <th className="px-4 py-3 text-right font-medium">{t.debt}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand-100">
            {debtors.data?.map((d) => (
              <tr key={d.student.id} className="hover:bg-sand-50">
                <td className="px-4 py-3">
                  <Link href={`/admin/students/${d.student.id}/finance`} className="font-medium text-brand-700 hover:underline">
                    {fullName(d.student)}
                  </Link>
                </td>
                <td className="max-sm:hidden px-4 py-3 whitespace-nowrap">{formatPhone(d.student.phone)}</td>
                <td className="max-sm:hidden px-4 py-3 text-right whitespace-nowrap">{formatSum(d.charged)}</td>
                <td className="max-sm:hidden px-4 py-3 text-right whitespace-nowrap">{formatSum(d.paid)}</td>
                <td className="px-4 py-3 text-right font-semibold whitespace-nowrap text-alert-600">{formatSum(-d.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {debtors.isLoading && <Spinner />}
        {debtors.data?.length === 0 && <p className="p-6 text-center text-sm text-sand-500">{t.noDebt}</p>}
      </div>
    </>
  );
}
