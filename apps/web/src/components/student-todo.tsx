'use client';

import { useQuery } from '@tanstack/react-query';
import { ClipboardList, Star } from 'lucide-react';
import Link from 'next/link';
import { formatDateOnly, formatDateTimeTashkent, uz, type StudentTodo as Todo } from '@edex/shared';
import { api } from '@/lib/api';
import { textAttrs } from '@/lib/bidi';
import { scoreTone } from './lms/my-scores';
import { Badge, Card, cx, EmptyState } from './ui';

const t = uz.studentTodo;

/** O'quvchi bosh sahifasi: qilinadigan vazifalar va oxirgi baholar. */
export function StudentTodo() {
  const d = useQuery({ queryKey: ['/student/todo'], queryFn: () => api.get<Todo>('/student/todo') }).data;
  if (!d) return null;
  const now = new Date().toISOString();
  return (
    <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <h2 className="mb-2 flex items-center gap-2 font-semibold">
          <ClipboardList className="size-5 text-brand-600" aria-hidden />
          {t.tasks}
          {d.tasks.length > 0 && <Badge tone="brand">{d.tasks.length}</Badge>}
        </h2>
        {!d.tasks.length && <EmptyState bare small icon={ClipboardList} text={t.noTasks} />}
        <ul className="divide-y divide-sand-100">
          {d.tasks.map((x) => {
            const late = !!x.dueAt && x.dueAt < now;
            return (
              <li key={x.id}>
                <Link href={`/student/groups/${x.groupId}?tab=assignments`} className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm hover:text-brand-700">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium break-words" {...textAttrs(x.title)}>
                      {x.title}
                    </span>
                    <span className="text-xs text-ink-muted">{x.groupName}</span>
                  </span>
                  <span className={cx('shrink-0 text-xs', late ? 'font-medium text-alert-600' : 'text-ink-muted')}>
                    {x.checkDate ? t.inClass(formatDateOnly(x.checkDate)) : x.dueAt ? (late ? t.late : t.due)(formatDateTimeTashkent(x.dueAt)) : t.noDue}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Card>
      <Card>
        <h2 className="mb-2 flex items-center gap-2 font-semibold">
          <Star className="size-5 text-amber-500" aria-hidden />
          {t.grades}
        </h2>
        {!d.grades.length && <EmptyState bare small icon={Star} text={t.noGrades} />}
        <ul className="divide-y divide-sand-100">
          {d.grades.map((g) => (
            <li key={`${g.groupId}|${g.date}`}>
              <Link href={`/student/groups/${g.groupId}?tab=grades`} className="flex min-h-12 items-center justify-between gap-3 py-2 text-sm hover:text-brand-700">
                <span>
                  <span className="block font-medium">{g.groupName}</span>
                  <span className="font-mono text-xs text-ink-muted">{formatDateOnly(g.date)}</span>
                </span>
                <span className={cx('grid size-9 place-items-center rounded-xl font-mono text-lg font-semibold', scoreTone(g.score / 5))}>{g.score}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
