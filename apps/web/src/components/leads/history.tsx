'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatDateTimeTashkent, formatPhone, LEAD_EVENT_KINDS, toQuery, uz, type LeadHistoryRow, type Paginated } from '@edex/shared';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { Pagination } from '../pagination';
import { Badge, EmptyState, ErrorText, Input, Select, Skeleton } from '../ui';
import { leadName, LEADS_KEY } from './fields';
import { EventIcon } from './lead-modal';

const t = uz.leads;
const PAGE = 20;
const STATUS = { OPEN: { tone: 'slate', label: t.open }, WON: { tone: 'green', label: t.won }, LOST: { tone: 'red', label: t.lost } } as const;

/** Barcha lidlar tarixi: kim, qachon, nima qilgan. Yopilgan lidlarniki ham. */
export function LeadHistory({ q, onOpen }: { q: string; onOpen: (id: string) => void }) {
  const [kind, setKind] = useState('');
  const [month, setMonth] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [q, kind, month]);
  const list = useQuery({
    queryKey: [LEADS_KEY, 'history', q, kind, month, page],
    queryFn: () => api.get<Paginated<LeadHistoryRow>>(`${LEADS_KEY}/history${toQuery({ q, kind, month, page, pageSize: PAGE })}`),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <div className="mb-3 grid grid-cols-2 gap-2 sm:flex">
        <Select className="sm:w-56" aria-label={t.allEvents} value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">{t.allEvents}</option>
          {LEAD_EVENT_KINDS.map((k) => <option key={k} value={k}>{t.events[k]}</option>)}
        </Select>
        <Input type="month" className="sm:w-44" aria-label={uz.finance.month} value={month} onChange={(e) => setMonth(e.target.value)} />
      </div>
      <div className="rounded-(--radius-card) bg-white ring-1 ring-sand-200">
        <ul className="divide-y divide-sand-100">
          {list.data?.items.map((ev) => (
            <li key={ev.id}>
              <button type="button" onClick={() => onOpen(ev.lead.id)} className="flex w-full items-start gap-3 px-4 py-3 text-left text-sm hover:bg-sand-50">
                <EventIcon kind={ev.kind} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium break-words">{leadName(ev.lead)}</span>
                    <Badge tone={STATUS[ev.lead.status].tone}>{STATUS[ev.lead.status].label}</Badge>
                    <span className="text-xs text-sand-500 tabular-nums">{formatPhone(ev.lead.phone)}</span>
                  </span>
                  <span className="mt-0.5 block break-words">
                    <span className="text-ink-muted">{t.events[ev.kind]}</span>
                    {ev.text && `: ${ev.text}`}
                  </span>
                  <span className="mt-0.5 block text-xs text-sand-500">
                    {formatDateTimeTashkent(ev.createdAt)}
                    {ev.actor && ` · ${fullName(ev.actor)}`}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {list.isLoading && <Skeleton />}
        {list.error && <ErrorText>{list.error.message}</ErrorText>}
        {list.data?.total === 0 && <EmptyState bare small icon={History} text={q || kind || month ? uz.common.nothingFound : t.historyEmpty} />}
      </div>
      {list.data && <Pagination page={page} pageSize={PAGE} total={list.data.total} onPage={setPage} />}
    </>
  );
}
