'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Check, SquareCheckBig } from 'lucide-react';
import { formatDateOnly, formatDateTimeTashkent, todayTashkent, uz, type StaffTaskRow } from '@edex/shared';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { toast } from './feedback';
import { Badge, Card, cx, PersonAvatar } from './ui';

const t = uz.staffTasks;

/** Vazifa qatori: chapda belgilash tugmasi. `assignee` — admin ro'yxatida kimga berilgani. */
export function TaskLine({ task, assignee, actions }: { task: StaffTaskRow; assignee?: boolean; actions?: React.ReactNode }) {
  const qc = useQueryClient();
  const today = todayTashkent();
  const done = !!task.doneAt;
  const mark = useMutation({
    mutationFn: () => api.put(`/tasks/${task.id}/done`, { done: !done }),
    onSuccess: () => Promise.all(['/tasks', '/admin/tasks', '/admin/stats'].map((k) => qc.invalidateQueries({ queryKey: [k] }))),
    onError: toast.error,
  });
  return (
    <li className="flex items-start gap-3 py-3">
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={`${done ? t.markOpen : t.markDone}: ${task.title}`}
        title={done ? t.markOpen : t.markDone}
        disabled={mark.isPending}
        onClick={() => mark.mutate()}
        className={cx(
          '-m-1.5 grid size-10 shrink-0 place-items-center rounded-full disabled:opacity-50',
          '[&>span]:transition-colors hover:[&>span]:ring-brand-600',
        )}
      >
        <span className={cx('grid size-6 place-items-center rounded-full ring-2', done ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-transparent ring-sand-300')}>
          <Check className="size-4" strokeWidth={3} aria-hidden />
        </span>
      </button>
      <div className="min-w-0 flex-1 space-y-1">
        <p className={cx('text-sm font-medium break-words', done && 'text-ink-muted line-through')}>{task.title}</p>
        {task.note && <p className="text-sm break-words whitespace-pre-line text-ink-soft">{task.note}</p>}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
          {assignee && (
            <span className="flex min-w-0 items-center gap-1.5 font-medium text-ink-soft">
              <PersonAvatar name={fullName(task.assignee)} size={20} />
              <span className="truncate">{fullName(task.assignee)}</span>
            </span>
          )}
          {task.doneAt ? (
            t.doneAt(formatDateTimeTashkent(task.doneAt))
          ) : (
            <Badge tone={task.dueDate < today ? 'red' : task.dueDate === today ? 'amber' : 'slate'}>
              <span className="flex items-center gap-1">
                <CalendarClock className="size-3.5" aria-hidden />
                {task.dueDate === today ? t.today : formatDateOnly(task.dueDate)}
              </span>
            </Badge>
          )}
          {!assignee && task.createdBy && <span>{t.from(fullName(task.createdBy))}</span>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 gap-1">{actions}</div>}
    </li>
  );
}

/** Ustoz bosh sahifasi: o'ziga berilgan vazifalar. Bo'lmasa ko'rinmaydi. */
export function MyTasks() {
  const q = useQuery({ queryKey: ['/tasks'], queryFn: () => api.get<StaffTaskRow[]>('/tasks') });
  const tasks = q.data ?? [];
  if (!tasks.length) return null;
  const open = tasks.filter((x) => !x.doneAt).length;
  return (
    <Card className="mb-6">
      <div className="mb-1 flex items-center gap-2">
        <SquareCheckBig className="size-5 text-brand-600" aria-hidden />
        <h2 className="font-semibold">{t.mine}</h2>
        {open > 0 && <Badge tone="brand">{open}</Badge>}
      </div>
      <ul className="divide-y divide-sand-100">
        {tasks.map((x) => (
          <TaskLine key={x.id} task={x} />
        ))}
      </ul>
    </Card>
  );
}
