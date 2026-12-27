'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarClock, PhoneCall, PhoneMissed, Users, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { contactIsFresh, formatDateOnly, formatPhone, formatSum, uz, type DebtorRow } from '@edex/shared';
import { Pills } from '@/components/report-parts';
import { ContactModal, LastContactLine } from '@/components/retention/contact-modal';
import { StatCard } from '@/components/stat-card';
import { Badge, Button, EmptyState, ErrorText, PageHeader, Skeleton } from '@/components/ui';
import { Pagination, usePaged } from '@/components/pagination';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';

const t = uz.finance;
const r = uz.retention;
const promiseTone = { WAITING: 'brand', TODAY: 'amber', BROKEN: 'red', PAID: 'slate' } as const;
type Filter = 'all' | 'due' | 'new';
const isDue = (d: DebtorRow) => d.promise === 'TODAY' || d.promise === 'BROKEN';
const isNew = (d: DebtorRow) => !contactIsFresh(d.contact?.at);

/** Oxirgi suhbat va va'da: jadval ustunida va telefonda ism ostida */
function ContactCell({ d }: { d: DebtorRow }) {
  return (
    <>
      {d.promise && <Badge tone={promiseTone[d.promise]}>{r.promise[d.promise](formatDateOnly(d.contact!.promiseDate))}</Badge>}
      <LastContactLine contact={d.contact} />
    </>
  );
}

export default function DebtorsPage() {
  const debtors = useQuery({ queryKey: ['/admin/finance/debtors'], queryFn: () => api.get<DebtorRow[]>('/admin/finance/debtors') });
  const [filter, setFilter] = useState<Filter>('all');
  const [contact, setContact] = useState<DebtorRow | null>(null);
  // bosh sahifadagi «va'da kuni keldi» havolasi
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('filter') === 'due') setFilter('due');
  }, []);
  const all = debtors.data ?? [];
  const total = all.reduce((s, d) => s - d.balance, 0);
  const due = all.filter(isDue).length;
  const fresh = all.filter(isNew).length;
  const rows = filter === 'due' ? all.filter(isDue) : filter === 'new' ? all.filter(isNew) : all;
  const { rows: paged, pager } = usePaged(rows, filter);

  return (
    <>
      <PageHeader title={uz.nav.debtors} />
      <ErrorText>{debtors.error?.message}</ErrorText>
      {debtors.isLoading && <Skeleton />}
      {debtors.data && !all.length && <EmptyState icon={Wallet} text={t.noDebt} />}
      {all.length > 0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard icon={Users} label={t.debtorsCount} value={all.length} tone="amber" />
            <StatCard icon={Wallet} label={t.totalDebt} value={<span className="text-base whitespace-nowrap sm:text-xl">{formatSum(total)}</span>} tone="alert" />
            <StatCard icon={CalendarClock} label={r.promisesDue} value={due} tone={due ? 'alert' : 'brand'} hint={r.promisesDueHint} />
            <StatCard icon={PhoneMissed} label={r.notContacted} value={fresh} tone={fresh ? 'indigo' : 'brand'} share={fresh / all.length} hint={r.notContactedHint} />
          </div>
          <Pills
            label={uz.admin.filterBy}
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: `${r.all} (${all.length})` },
              { value: 'due', label: `${r.promisesDue} (${due})` },
              { value: 'new', label: `${r.notContacted} (${fresh})` },
            ]}
          />
          {!rows.length ? (
            <EmptyState small icon={PhoneCall} text={r.filterEmpty} />
          ) : (
            <div className="overflow-x-auto rounded-(--radius-card) bg-white ring-1 ring-sand-200">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-sand-200 bg-sand-50 text-xs text-sand-500 uppercase">
                  <tr>
                    <th className="px-4 py-3 font-medium">{t.student}</th>
                    <th className="px-4 py-3 font-medium max-lg:hidden">{r.contact}</th>
                    <th className="px-4 py-3 text-right font-medium max-xl:hidden">{t.charged}</th>
                    <th className="px-4 py-3 text-right font-medium max-xl:hidden">{t.paid}</th>
                    <th className="px-4 py-3 text-right font-medium">{t.debt}</th>
                    <th className="py-3 pr-4">
                      <span className="sr-only">{uz.common.actions}</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand-100">
                  {paged.map((d) => (
                    <tr key={d.student.id} className="hover:bg-sand-50">
                      <td className="px-4 py-3">
                        <Link href={`/admin/students/${d.student.id}?tab=finance`} className="font-medium text-brand-700 hover:underline">
                          {fullName(d.student)}
                        </Link>
                        <div className="text-xs whitespace-nowrap text-ink-muted">{formatPhone(d.student.phone)}</div>
                        <div className="mt-1 space-y-1 lg:hidden">
                          <ContactCell d={d} />
                        </div>
                      </td>
                      <td className="max-w-72 space-y-1 px-4 py-3 max-lg:hidden">
                        <ContactCell d={d} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap max-xl:hidden">{formatSum(d.charged)}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap max-xl:hidden">{formatSum(d.paid)}</td>
                      <td className="px-4 py-3 text-right font-semibold whitespace-nowrap text-alert-600">{formatSum(-d.balance)}</td>
                      <td className="py-3 pr-4 text-right">
                        <Button size="sm" onClick={() => setContact(d)}>
                          <PhoneCall className="size-4" aria-hidden />
                          {r.contact}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination {...pager} />
        </div>
      )}
      {contact && <ContactModal studentId={contact.student.id} name={fullName(contact.student)} onClose={() => setContact(null)} />}
    </>
  );
}
