'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { formatDateOnly, uz, type TodayTopic } from '@edex/shared';
import { api } from '@/lib/api';
import { Card } from '../ui';

const t = uz.plan;

/** Bosh sahifadagi "Bugungi mavzu": har bir guruh uchun. */
export function TodayTopics({ hrefBase }: { hrefBase: '/teacher/groups' | '/student/groups' }) {
  const q = useQuery({ queryKey: ['/me/today-topics'], queryFn: () => api.get<TodayTopic[]>('/me/today-topics') });
  const rows = (q.data ?? []).filter((r) => r.lesson || r.next);
  if (!rows.length) return null;
  return (
    <section className="mb-6">
      <h2 className="mb-3 flex items-center gap-2 text-xl">
        <Sparkles className="size-5 text-brand-600" aria-hidden />
        {t.todayTopic}
      </h2>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => (
          <Link key={r.groupId} href={`${hrefBase}/${r.groupId}`}>
            <Card className="h-full space-y-2 transition hover:ring-brand-600">
              <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                <span className="font-semibold text-ink-soft">{r.groupName}</span>
                {r.courseName && <span className="truncate">{r.courseName}</span>}
              </div>
              {r.lesson ? (
                <>
                  <div className="text-lg leading-snug font-semibold">{r.lesson.title}</div>
                  {r.lesson.terms.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {r.lesson.terms.slice(0, 6).map((x) => (
                        <span key={x.term} className="rounded-md bg-brand-50 px-2 py-0.5 font-mono text-xs text-brand-800">
                          {x.term}
                        </span>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="text-sm text-ink-muted">{t.noLessonToday}</div>
              )}
              {r.next && (
                <div className="flex items-center gap-1.5 border-t border-sand-100 pt-2 text-xs text-ink-muted">
                  <ArrowRight className="size-3.5" aria-hidden />
                  {t.nextTopic}: <span className="truncate font-medium text-ink-soft">{r.next.title}</span>
                  {r.next.date && <span className="ml-auto shrink-0 font-mono">{formatDateOnly(r.next.date)}</span>}
                </div>
              )}
            </Card>
          </Link>
        ))}
      </div>
    </section>
  );
}
