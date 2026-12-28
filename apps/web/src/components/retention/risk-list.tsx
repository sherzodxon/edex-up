'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { HeartPulse, LogOut, PhoneCall, PhoneMissed, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { contactIsFresh, formatSum, RISK_HIGH, uz, type RiskReason, type RiskRow } from '@edex/shared';
import { Pagination, usePaged } from '@/components/pagination';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { Pills } from '../report-parts';
import { StatCard } from '../stat-card';
import { Badge, Button, cx, EmptyState, ErrorText, PersonAvatar, Skeleton } from '../ui';
import { ContactModal, LastContactLine } from './contact-modal';
import { LeaveModal } from './leave-modal';

const t = uz.retention;
const reasonText = (r: RiskReason) => (r.kind === 'DEBT' ? t.reason.DEBT(formatSum(r.value)) : t.reason[r.kind](r.value));

export function RiskChips({ reasons, high }: { reasons: RiskReason[]; high: boolean }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {reasons.map((x) => (
        <li key={x.kind} className={cx('rounded-lg px-2 py-1 text-xs font-medium', high ? 'bg-alert-50 text-alert-600' : 'bg-amber-50 text-amber-700')}>
          {reasonText(x)}
        </li>
      ))}
    </ul>
  );
}

type Filter = 'all' | 'high' | 'new';

export function RiskList() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['/admin/retention', 'risk'], queryFn: () => api.get<RiskRow[]>('/admin/retention/risk') });
  const [filter, setFilter] = useState<Filter>('all');
  const [contact, setContact] = useState<RiskRow | null>(null);
  const [leaving, setLeaving] = useState<RiskRow | null>(null);
  const all = q.data ?? [];
  const isHigh = (r: RiskRow) => r.score >= RISK_HIGH;
  const isNew = (r: RiskRow) => !contactIsFresh(r.contact?.at);
  const high = all.filter(isHigh).length;
  const fresh = all.filter(isNew).length;
  const rows = filter === 'high' ? all.filter(isHigh) : filter === 'new' ? all.filter(isNew) : all;
  const { rows: paged, pager } = usePaged(rows, filter);
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">{t.riskHint}</p>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton />}
      {q.data && !all.length && <EmptyState icon={HeartPulse} text={t.riskEmpty} />}
      {all.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <StatCard icon={TriangleAlert} label={t.high} value={high} tone="alert" share={high / all.length} hint={t.highHint} />
            <StatCard icon={HeartPulse} label={t.medium} value={all.length - high} tone="amber" share={(all.length - high) / all.length} />
            <StatCard className="max-lg:col-span-2" icon={PhoneMissed} label={t.notContacted} value={fresh} tone={fresh ? 'indigo' : 'brand'} share={fresh / all.length} hint={t.notContactedHint} />
          </div>
          <Pills
            label={uz.admin.filterBy}
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: `${t.all} (${all.length})` },
              { value: 'high', label: `${t.high} (${high})` },
              { value: 'new', label: `${t.notContacted} (${fresh})` },
            ]}
          />
          {!rows.length && <EmptyState small icon={HeartPulse} text={t.filterEmpty} />}
          <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {paged.map((r) => (
              <li key={r.id} className="flex min-w-0 flex-col gap-3 rounded-(--radius-card) bg-white p-4 ring-1 ring-sand-200">
                <div className="flex items-center gap-3">
                  <PersonAvatar name={fullName(r)} src={r.photoPath} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/students/${r.id}`} className="block truncate font-medium hover:text-brand-700 hover:underline">
                      {fullName(r)}
                    </Link>
                    <div className="truncate text-xs text-ink-muted">{r.groups.map((g) => g.name).join(', ')}</div>
                  </div>
                  <Badge tone={isHigh(r) ? 'red' : 'amber'}>{isHigh(r) ? t.high : t.medium}</Badge>
                </div>
                <RiskChips reasons={r.reasons} high={isHigh(r)} />
                <div className="mt-auto flex items-end justify-between gap-3 border-t border-sand-100 pt-3">
                  <LastContactLine contact={r.contact} />
                  <div className="flex shrink-0 gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setLeaving(r)}>
                      <LogOut className="size-4" aria-hidden />
                      {t.leave}
                    </Button>
                    <Button size="sm" keepLabel onClick={() => setContact(r)}>
                      <PhoneCall className="size-4" aria-hidden />
                      {t.contact}
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Pagination {...pager} />
        </>
      )}
      {contact && <ContactModal studentId={contact.id} name={fullName(contact)} onClose={() => setContact(null)} />}
      {leaving && (
        <LeaveModal
          student={leaving}
          onClose={() => setLeaving(null)}
          onDone={() => {
            setLeaving(null);
            void qc.invalidateQueries({ queryKey: ['/admin/students'] });
          }}
        />
      )}
    </div>
  );
}
