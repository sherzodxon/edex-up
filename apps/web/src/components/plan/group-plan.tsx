'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarDays, CheckCircle2, ChevronDown, Circle, CircleDot } from 'lucide-react';
import { useState } from 'react';
import { formatDateOnly, uz, type GroupPlan, type GroupPlanItem } from '@edex/shared';
import { api } from '@/lib/api';
import { Badge, Card, cx, EmptyState, ErrorText, Spinner } from '../ui';
import { LessonView } from './lesson-view';

const t = uz.plan;
const ICON = { done: CheckCircle2, today: CircleDot, upcoming: Circle } as const;

function Row({ item, n, open, onToggle }: { item: GroupPlanItem; n: number; open: boolean; onToggle: () => void }) {
  const Icon = ICON[item.state];
  return (
    <li className={cx('rounded-xl ring-1 transition-colors', item.state === 'today' ? 'bg-brand-50 ring-brand-500' : 'bg-white ring-sand-200')}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <Icon className={cx('size-5 shrink-0', item.state === 'upcoming' ? 'text-sand-300' : 'text-brand-600')} aria-hidden />
        <span className="w-14 shrink-0 font-mono text-xs text-ink-muted">{t.lesson(n)}</span>
        <span className={cx('min-w-0 flex-1 truncate text-sm font-medium', item.state === 'upcoming' && 'text-ink-soft')}>{item.title}</span>
        {item.state === 'today' && <Badge tone="brand">{t.today}</Badge>}
        {item.date && <span className="hidden shrink-0 font-mono text-xs text-ink-muted sm:inline">{formatDateOnly(item.date)}</span>}
        <ChevronDown className={cx('size-4 shrink-0 text-ink-muted transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div className="border-t border-sand-200 px-5 py-5">
          <LessonView lesson={item} />
        </div>
      )}
    </li>
  );
}

/** Guruh rejasi: staff — butun reja sanalari bilan, o'quvchi — faqat o'tilgan mavzular. */
export function GroupPlanTab({ groupId, staff }: { groupId: string; staff: boolean }) {
  const plan = useQuery({ queryKey: [`/groups/${groupId}/plan`], queryFn: () => api.get<GroupPlan>(`/groups/${groupId}/plan`) });
  const [open, setOpen] = useState<string | null>(null);
  const d = plan.data;
  if (plan.isLoading) return <Spinner />;
  if (!d) return <ErrorText>{plan.error?.message}</ErrorText>;
  if (!d.course) return <EmptyState text={t.emptyCourse} />;
  if (!d.items.length) return <EmptyState text={staff ? t.empty : t.nothingPassed} />;

  const opened = open ?? d.items.find((x) => x.state === 'today')?.id ?? null;
  const months = [...new Set(d.items.map((x) => x.month))];
  const indexOf = new Map(d.items.map((x, i) => [x.id, i + 1]));
  return (
    <div className="space-y-4">
      {staff && (
        <Card className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-medium">{d.course.name}</span>
            <span className="font-mono text-ink-muted">{t.progress(d.done, d.total)}</span>
          </div>
          <div className="h-2 rounded-full bg-sand-100">
            <div className="h-2 rounded-full bg-brand-600" style={{ width: `${d.total ? (d.done / d.total) * 100 : 0}%` }} />
          </div>
          {!d.hasSchedule && (
            <p className="flex items-center gap-2 text-xs text-amber-700">
              <CalendarDays className="size-4" aria-hidden />
              {t.noSchedule}
            </p>
          )}
        </Card>
      )}
      {months.map((m) => (
        <section key={m}>
          <h3 className="mb-2 text-lg">{t.month(m)}</h3>
          <ol className="space-y-2">
            {d.items
              .filter((x) => x.month === m)
              .map((x) => (
                <Row key={x.id} item={x} n={indexOf.get(x.id)!} open={opened === x.id} onToggle={() => setOpen(opened === x.id ? '' : x.id)} />
              ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
