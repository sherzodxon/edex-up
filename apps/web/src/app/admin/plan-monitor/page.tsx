'use client';

import { useQuery } from '@tanstack/react-query';
import { ClipboardPen, CornerDownRight, Pencil, ListTree } from 'lucide-react';
import Link from 'next/link';
import { formatDateOnly, formatDateTimeTashkent, uz, type PlanMonitor } from '@edex/shared';
import { Badge, Card, EmptyState, ErrorText, PageHeader, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';

const t = uz.plan;

/** Reja nazorati: har bir faol guruh rejaning qayerida, ustoz hisobotlari va qo'shimcha darslar. */
export default function PlanMonitorPage() {
  const q = useQuery({ queryKey: ['/admin/plan/monitor'], queryFn: () => api.get<PlanMonitor>('/admin/plan/monitor') });
  const d = q.data;
  return (
    <>
      <PageHeader title={t.monitor} />
      <p className="mb-4 text-sm text-ink-muted">{t.monitorHint}</p>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton />}
      {d && (
        <div className="space-y-6">
          <div className="overflow-x-auto rounded-(--radius-card) bg-white ring-1 ring-sand-200">
            <table className="w-full sm:min-w-[900px] text-left text-sm">
              <thead className="border-b border-sand-200 bg-sand-50 text-xs text-sand-500 uppercase">
                <tr>
                  <th className="px-4 py-3 font-medium">{uz.nav.groups}</th>
                  <th className="px-4 py-3 font-medium">{t.colProgress}</th>
                  <th className="max-sm:hidden px-4 py-3 font-medium">{t.colToday}</th>
                  <th className="max-sm:hidden px-4 py-3 text-right font-medium">{t.colPartial}</th>
                  <th className="max-sm:hidden px-4 py-3 text-right font-medium">{t.colExtras}</th>
                  <th className="max-sm:hidden px-4 py-3 text-right font-medium">{t.colReports}</th>
                  <th className="max-sm:hidden px-4 py-3 font-medium">{t.colLastReport}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand-100">
                {d.groups.map((g) => (
                  <tr key={g.groupId}>
                    <td className="px-4 py-3">
                      <Link href={`/admin/groups/${g.groupId}`} className="font-medium hover:text-brand-700">
                        {g.groupName}
                      </Link>
                      <div className="text-xs text-ink-muted">
                        {g.courseName}
                        {g.teacherName && ` · ${g.teacherName}`}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs">
                        {g.done} / {g.total}
                      </div>
                      <div className="mt-1 h-1.5 w-28 rounded-full bg-sand-100">
                        <div className="h-1.5 rounded-full bg-brand-600" style={{ width: `${g.total ? (g.done / g.total) * 100 : 0}%` }} />
                      </div>
                    </td>
                    <td className="max-sm:hidden max-w-56 truncate px-4 py-3">{g.todayTitle ?? <span className="text-ink-muted">{uz.common.none}</span>}</td>
                    <td className="max-sm:hidden px-4 py-3 text-right font-mono">{g.partial ? <Badge tone="amber">{g.partial}</Badge> : 0}</td>
                    <td className="max-sm:hidden px-4 py-3 text-right font-mono">{g.extras}</td>
                    <td className="max-sm:hidden px-4 py-3 text-right font-mono">{g.reports}</td>
                    <td className="max-sm:hidden px-4 py-3 font-mono text-xs whitespace-nowrap">{g.lastReport ? formatDateOnly(g.lastReport) : uz.common.none}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!d.groups.length && <EmptyState bare small icon={ListTree} text={uz.common.empty} />}
          </div>

          <section>
            <h2 className="mb-3 text-xl">{t.activity}</h2>
            {d.activity.length ? (
              <Card className="divide-y divide-sand-100 p-0">
                {d.activity.map((a, i) => (
                  <div key={i} className="flex gap-3 px-4 py-3">
                    {a.kind === 'report' ? (
                      <ClipboardPen className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
                    ) : a.kind === 'edit' ? (
                      <Pencil className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden />
                    ) : (
                      <CornerDownRight className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden />
                    )}
                    <div className="min-w-0 flex-1 text-sm">
                      <div>
                        <span className="font-medium">{a.authorName ?? uz.common.none}</span>{' '}
                        <span className="text-ink-muted">{a.kind === 'report' ? t.activityReport : a.kind === 'edit' ? t.activityEdit : t.activityExtra}</span>{' '}
                        <Link href={`/admin/groups/${a.groupId}`} className="font-medium hover:text-brand-700">
                          {a.groupName}
                        </Link>
                        : {a.title}
                        {a.status && (
                          <span className="ml-2">
                            <Badge tone={a.status === 'DONE' ? 'green' : 'amber'}>{a.status === 'DONE' ? t.statusDone : t.statusPartial}</Badge>
                          </span>
                        )}
                      </div>
                      {a.text && <p className="mt-0.5 truncate text-xs text-ink-muted">{a.text}</p>}
                    </div>
                    <span className="shrink-0 font-mono text-xs text-ink-muted">{formatDateTimeTashkent(a.at)}</span>
                  </div>
                ))}
              </Card>
            ) : (
              <EmptyState text={t.noActivity} />
            )}
          </section>
        </div>
      )}
    </>
  );
}
