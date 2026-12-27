'use client';

import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, ListTodo, Pencil, Plus, SquareCheckBig, Trash2, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { staffTaskCreateSchema, staffTaskUpdateSchema, todayTashkent, uz, type Person, type StaffTaskRow } from '@edex/shared';
import { EntityForm, type FieldDef } from '@/components/entity-form';
import { ask, toast } from '@/components/feedback';
import { Pills, Section } from '@/components/report-parts';
import { TaskLine } from '@/components/staff-tasks';
import { StatCard } from '@/components/stat-card';
import { Button, EmptyState, ErrorText, PageHeader, Select, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';

const t = uz.staffTasks;
const KEY = '/admin/tasks';

export default function StaffTasksPage() {
  const qc = useQueryClient();
  const [view, setView] = useState<'open' | 'done'>('open');
  const [person, setPerson] = useState('');
  const [editing, setEditing] = useState<StaffTaskRow | 'new' | null>(null);
  const q = useQuery({ queryKey: [KEY, view], queryFn: () => api.get<StaffTaskRow[]>(`${KEY}?done=${view === 'done'}`), placeholderData: keepPreviousData });
  const staff = useQuery({ queryKey: ['/admin/leads/staff'], queryFn: () => api.get<Person[]>('/admin/leads/staff') });
  const refresh = () => {
    for (const key of [KEY, '/admin/stats']) void qc.invalidateQueries({ queryKey: [key] });
  };

  const today = todayTashkent();
  // almashtirish paytida eski ro'yxat boshqa tab nomi ostida chiqmasin
  const rows = (q.data ?? []).filter((x) => (view === 'done') === !!x.doneAt);
  const shown = rows.filter((x) => !person || x.assignee.id === person);
  const overdue = shown.filter((x) => x.dueDate < today);
  const sections =
    view === 'done'
      ? [{ title: t.done, items: shown }]
      : [
          { title: t.overdue, items: overdue },
          { title: t.today, items: shown.filter((x) => x.dueDate === today) },
          { title: t.later, items: shown.filter((x) => x.dueDate > today) },
        ];
  const fields: FieldDef[] = [
    { name: 'title', label: t.name, placeholder: t.namePlaceholder },
    { name: 'note', label: t.note, type: 'textarea' },
    { name: 'dueDate', label: t.dueDate, type: 'date' },
    { name: 'assigneeIds', label: t.assignees, type: 'checklist', hint: t.assigneesHint, options: (staff.data ?? []).map((p) => ({ value: p.id, label: fullName(p) })), createOnly: true },
  ];

  return (
    <>
      <PageHeader
        title={t.title}
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" aria-hidden />
            {t.add}
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Pills label={t.title} options={(['open', 'done'] as const).map((v) => ({ value: v, label: t[v] }))} value={view} onChange={setView} />
        <div className="w-full sm:w-64">
          <Select aria-label={t.byPerson} value={person} onChange={(e) => setPerson(e.target.value)}>
            <option value="">{t.everyone}</option>
            {staff.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {fullName(p)}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton />}
      {q.data && !q.isPlaceholderData && !shown.length && (view === 'open' ? <EmptyState icon={SquareCheckBig} text={t.allDone} hint={t.allDoneHint} /> : <EmptyState icon={ListTodo} text={t.noneDone} />)}
      {shown.length > 0 && (
        <div className="space-y-4">
          {view === 'open' && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              <StatCard icon={ListTodo} label={t.open} value={shown.length} hint={t.people(new Set(shown.map((x) => x.assignee.id)).size)} />
              <StatCard icon={TriangleAlert} label={t.overdue} value={overdue.length} tone={overdue.length ? 'alert' : 'brand'} share={overdue.length / shown.length} hint={t.ofOpen(Math.round((overdue.length / shown.length) * 100))} />
              <StatCard className="max-lg:col-span-2" icon={CalendarClock} label={t.today} value={sections[1].items.length} tone="amber" share={sections[1].items.length / shown.length} hint={t.ofOpen(Math.round((sections[1].items.length / shown.length) * 100))} />
            </div>
          )}
          {sections
            .filter((s) => s.items.length)
            .map((s) => (
              <Section key={s.title} title={s.title}>
                <ul className="divide-y divide-sand-100">
                  {s.items.map((x) => (
                    <TaskLine
                      key={x.id}
                      task={x}
                      assignee
                      actions={
                        <>
                          {!x.doneAt && (
                            <Button size="sm" variant="ghost" aria-label={uz.common.edit} title={uz.common.edit} onClick={() => setEditing(x)}>
                              <Pencil className="size-4" aria-hidden />
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={uz.common.delete}
                            title={uz.common.delete}
                            onClick={() => ask(t.deleteConfirm(x.title), () => api.delete(`${KEY}/${x.id}`).then(refresh))}
                          >
                            <Trash2 className="size-4 text-alert-600" aria-hidden />
                          </Button>
                        </>
                      }
                    />
                  ))}
                </ul>
              </Section>
            ))}
        </div>
      )}
      {editing && (
        <EntityForm
          title={editing === 'new' ? t.add : t.edit}
          isEdit={editing !== 'new'}
          fields={fields}
          initial={editing === 'new' ? { title: '', note: '', dueDate: today, assigneeIds: person ? [person] : [] } : { title: editing.title, note: editing.note ?? '', dueDate: editing.dueDate }}
          schema={editing === 'new' ? staffTaskCreateSchema : staffTaskUpdateSchema}
          onClose={() => setEditing(null)}
          onSubmit={async (d) => {
            if (editing === 'new') {
              const { created } = await api.post<{ created: number }>(KEY, d);
              toast.success(t.sent(created));
            } else {
              await api.patch(`${KEY}/${editing.id}`, d);
              toast.success(uz.common.saved);
            }
            setEditing(null);
            refresh();
          }}
        />
      )}
    </>
  );
}
