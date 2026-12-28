'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Trophy } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { currentMonth, toQuery, uz, type CoinRatingRow, type Paginated } from '@edex/shared';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import type { Option } from './entity-form';
import { Pagination } from './pagination';
import { Card, cx, EmptyState, ErrorText, Input, Select, Skeleton } from './ui';

const t = uz.coins;
const MEDAL = ['bg-amber-100 text-amber-800', 'bg-sand-200 text-ink', 'bg-orange-100 text-orange-800'];

/** Oy bo'yicha eng ko'p coin yig'ganlar (guruh bo'yicha ham) */
export function CoinRating({ groups }: { groups: Option[] }) {
  const [month, setMonth] = useState(currentMonth());
  const [groupId, setGroupId] = useState('');
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['/admin/coins/rating', { month, groupId, page }],
    queryFn: () => api.get<Paginated<CoinRatingRow>>(`/admin/coins/rating${toQuery({ month, groupId, page })}`),
    placeholderData: keepPreviousData,
  });
  const max = Math.max(1, q.data?.items[0]?.total ?? 1);
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2">
        <Input type="month" className="sm:max-w-44" aria-label={uz.finance.month} value={month} onChange={(e) => (setMonth(e.target.value), setPage(1))} />
        {groups.length > 0 && (
          <Select className="sm:max-w-48" aria-label={uz.fields.group} value={groupId} onChange={(e) => (setGroupId(e.target.value), setPage(1))}>
            <option value="">
              {uz.fields.group}: {uz.common.all}
            </option>
            {groups.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </Select>
        )}
      </div>
      <p className="mb-3 text-sm text-ink-muted">{t.ratingHint}</p>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton kind="rows" />}
      {q.data?.total === 0 && <EmptyState icon={Trophy} text={t.ratingEmpty} />}
      {!!q.data?.items.length && (
        <Card className={cx('transition-opacity', q.isPlaceholderData && 'opacity-50')}>
          <ol className="divide-y divide-sand-100">
            {q.data.items.map((r) => (
              <li key={r.student.id} className="flex items-center gap-3 py-3">
                <span className={cx('grid size-9 shrink-0 place-items-center rounded-full font-mono text-sm font-semibold', MEDAL[r.place - 1] ?? 'text-ink-muted')} aria-label={`${t.place}: ${r.place}`}>
                  {r.place}
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={`/admin/students/${r.student.id}`} className="font-medium hover:text-brand-700">
                    {fullName(r.student)}
                  </Link>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sand-100" aria-hidden>
                    <div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.max(0, (r.total / max) * 100)}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">
                    +{r.given}
                    {r.fined > 0 && <span className="text-alert-600"> −{r.fined}</span>} · {t.balance}: {r.balance}
                  </p>
                </div>
                <b className={cx('font-mono text-lg', r.total < 0 ? 'text-alert-600' : 'text-brand-700')}>{r.total}</b>
              </li>
            ))}
          </ol>
        </Card>
      )}
      {q.data && <Pagination page={page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />}
    </>
  );
}
