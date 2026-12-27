'use client';

import { useQuery } from '@tanstack/react-query';
import { Phone, Users } from 'lucide-react';
import Link from 'next/link';
import { formatDateOnly, formatSum, uz, type Period, type StatPeople, type StatPeopleKind } from '@edex/shared';
import { Badge, EmptyState, ErrorText, Modal, PersonAvatar, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';

const t = uz.dash;

/** Karta ortidagi o'quvchilar: kim, qaysi guruhda, qachon; qo'ng'iroq tugmasi bilan. */
export function PeopleModal({ kind, period, onClose }: { kind: StatPeopleKind; period: Period; onClose: () => void }) {
  const url = `/admin/stats/people?kind=${kind}&from=${period.from}&to=${period.to}`;
  const q = useQuery({ queryKey: [url], queryFn: () => api.get<StatPeople>(url) });
  const d = q.data;
  return (
    <Modal title={t.people[kind]} onClose={onClose}>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton kind="rows" />}
      {d && !d.total && <EmptyState bare small icon={Users} text={t.peopleEmpty} />}
      {d && d.total > d.rows.length && <p className="mb-2 text-xs text-ink-muted">{t.shown(d.rows.length, d.total)}</p>}
      <ul className="divide-y divide-sand-100">
        {d?.rows.map((r) => (
          <li key={r.id} className="flex items-center gap-3 py-2.5">
            <PersonAvatar name={fullName(r)} src={r.photoPath} />
            <div className="min-w-0 flex-1">
              <Link href={`/admin/students/${r.id}`} className="block truncate font-medium hover:text-brand-700 hover:underline">
                {fullName(r)}
              </Link>
              <div className="truncate text-xs text-ink-muted">{[r.date && formatDateOnly(r.date), r.groups.join(', ')].filter(Boolean).join(' · ')}</div>
            </div>
            {r.count !== null && <Badge tone="red">{t.missed(r.count)}</Badge>}
            {r.amount !== null && <span className="font-mono text-sm font-semibold whitespace-nowrap tabular-nums">{formatSum(r.amount)}</span>}
            {r.phone && (
              <a href={`tel:${r.phone}`} aria-label={t.call(fullName(r))} className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 transition hover:bg-brand-100">
                <Phone className="size-4" aria-hidden />
              </a>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
