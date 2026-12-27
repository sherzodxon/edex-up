'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { currentMonth, formatDateOnly, todayTashkent, uz, weekdayOf, type HolidayRow } from '@edex/shared';
import { Button, Card, cx, ErrorText, Input, PageHeader, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { promptDialog, toast } from '@/components/feedback';

const t = uz.holidays;

/** Oy kalendari: kunni bosish — dam olish kuni qo'yish/olib tashlash. */
export default function HolidaysPage() {
  const qc = useQueryClient();
  const [month, setMonth] = useState(currentMonth());
  const key = ['/admin/holidays', month];
  const list = useQuery({ queryKey: key, queryFn: () => api.get<HolidayRow[]>(`/admin/holidays?month=${month}`) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['/admin/holidays'] });
  const set = useMutation({
    mutationFn: ({ date, title }: { date: string; title: string }) => api.put(`/admin/holidays/${date}`, { title }),
    onSuccess: refresh,
    onError: toast.error,
  });
  const del = useMutation({ mutationFn: (date: string) => api.delete(`/admin/holidays/${date}`), onSuccess: refresh, onError: toast.error });

  const byDate = new Map((list.data ?? []).map((h) => [h.date, h]));
  const days = Array.from({ length: new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const lead = days.length ? weekdayOf(days[0]) - 1 : 0;
  const today = todayTashkent();
  const busy = set.isPending || del.isPending;

  return (
    <>
      <PageHeader title={t.title} actions={<Input type="month" aria-label={uz.finance.month} className="w-48" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />} />
      <p className="-mt-2 mb-4 text-sm text-ink-muted">{t.hint}</p>
      <ErrorText>{list.error?.message}</ErrorText>
      {list.isLoading ? (
        <Skeleton />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Card>
            <div className="grid grid-cols-7 gap-1.5 text-center">
              {uz.weekdaysShort.slice(1).map((w) => (
                <div key={w} className="pb-1 text-xs font-semibold text-ink-muted">
                  {w}
                </div>
              ))}
              {Array.from({ length: lead }, (_, i) => (
                <div key={`x${i}`} />
              ))}
              {days.map((d) => {
                const h = byDate.get(d);
                const weekend = weekdayOf(d) === 7;
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={busy}
                    aria-pressed={!!h}
                    title={h?.title}
                    onClick={() => (h ? del.mutate(d) : set.mutate({ date: d, title: t.defaultTitle }))}
                    className={cx(
                      'flex aspect-square flex-col items-center justify-center rounded-xl text-sm ring-1 transition-colors disabled:opacity-60',
                      h ? 'bg-alert-50 font-semibold text-alert-600 ring-alert-500/40' : 'bg-white ring-sand-200 hover:bg-sand-100',
                      weekend && !h && 'text-ink-muted',
                      d === today && 'ring-2 ring-brand-500',
                    )}
                  >
                    <span className="font-mono">{Number(d.slice(8))}</span>
                    {h && <span className="mt-0.5 max-w-full truncate px-1 text-[10px] font-normal">{h.title}</span>}
                  </button>
                );
              })}
            </div>
          </Card>
          <Card className="space-y-3">
            <h2 className="text-lg">{t.count(list.data?.length ?? 0)}</h2>
            <ul className="divide-y divide-sand-100">
              {list.data?.map((h) => (
                <li key={h.date} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block font-mono text-xs text-ink-muted">{formatDateOnly(h.date)}</span>
                    <span className="block truncate font-medium">{h.title}</span>
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={uz.common.edit}
                    className="size-8 px-0"
                    onClick={async () => {
                      const title = await promptDialog({ title: t.name, defaultValue: h.title, required: true, confirmLabel: uz.common.save });
                      if (title) set.mutate({ date: h.date, title });
                    }}
                  >
                    <Pencil className="size-3.5" aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </>
  );
}
