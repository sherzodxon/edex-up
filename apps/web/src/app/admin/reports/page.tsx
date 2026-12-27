'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { currentMonth, uz, type MonthReport } from '@edex/shared';
import { toast } from '@/components/feedback';
import { CoursesReport } from '@/components/reports/courses';
import { DiscountsReport } from '@/components/reports/discounts';
import { FillReport } from '@/components/reports/fill';
import { PlanReport } from '@/components/reports/plan';
import { TeachersReport } from '@/components/reports/teachers';
import { Button, cx, ErrorText, Input, PageHeader, Skeleton } from '@/components/ui';
import { api, downloadFile } from '@/lib/api';

const t = uz.reports;
const VIEWS = { courses: CoursesReport, discounts: DiscountsReport, fill: FillReport, teachers: TeachersReport };
type Tab = keyof typeof VIEWS | 'plan';
const TABS = [...Object.keys(VIEWS), 'plan'] as Tab[];

export default function ReportsPage() {
  const [tab, setTab] = useState<Tab>('courses');
  const [month, setMonth] = useState(currentMonth());
  useEffect(() => {
    const asked = TABS.find((x) => x === new URLSearchParams(window.location.search).get('tab'));
    if (asked) setTab(asked);
  }, []);
  const q = useQuery({ queryKey: ['/admin/reports', month], queryFn: () => api.get<MonthReport>(`/admin/reports?month=${month}`), placeholderData: keepPreviousData, enabled: tab !== 'plan' });
  const View = tab === 'plan' ? null : VIEWS[tab];
  return (
    <>
      <PageHeader
        title={uz.nav.reports}
        actions={View && (
          <Button variant="secondary" onClick={() => downloadFile(`/admin/reports/export?month=${month}`, `hisobot-${month}.xlsx`).catch(toast.error)}>
            <Download className="size-4" aria-hidden />
            {t.excel}
          </Button>
        )}
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label={uz.nav.reports} className="grid w-full grid-cols-2 gap-1 rounded-xl bg-sand-100 p-1 sm:flex sm:w-fit">
          {TABS.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => {
                setTab(k);
                window.history.replaceState(null, '', `?tab=${k}`);
              }}
              className={cx('rounded-lg px-4 py-2 text-sm font-medium transition-colors max-sm:last:odd:col-span-2', tab === k ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink')}
            >
              {t.tabs[k]}
            </button>
          ))}
        </div>
        {tab === 'fill' ? (
          <span className="text-xs text-ink-muted">{t.now}</span>
        ) : (
          <Input type="month" aria-label={uz.finance.month} className="w-44" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        )}
      </div>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton kind="stats" />}
      {tab === 'plan' && <PlanReport month={month} />}
      {View && q.data && (
        <div className={cx('transition-opacity', q.isPlaceholderData && 'opacity-50')}>
          <View data={q.data} />
        </div>
      )}
    </>
  );
}
