'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, FileSpreadsheet, FileText, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { ApiError, uz, type CoursePlan, type PlanLessonDraft, type PlanLessonRow } from '@edex/shared';
import { LessonView } from '@/components/plan/lesson-view';
import { Markdown } from '@/components/plan/markdown';
import { BackLink, Button, Card, cx, EmptyState, ErrorText, Field, Input, PageHeader, Spinner, Textarea } from '@/components/ui';
import { api, downloadFile, uploadFile } from '@/lib/api';

const t = uz.plan;
type Draft = Pick<PlanLessonRow, 'month' | 'title' | 'content' | 'terms'>;

function Editor({ initial, onSave, onCancel }: { initial: Draft; onSave: (d: Draft) => Promise<unknown>; onCancel: () => void }) {
  const [d, setD] = useState(initial);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const setTerm = (i: number, patch: Partial<Draft['terms'][number]>) => setD({ ...d, terms: d.terms.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  async function save() {
    setBusy(true);
    setError(undefined);
    try {
      await onSave({ ...d, terms: d.terms.filter((x) => x.term.trim()) });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : uz.errors.unknown);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
        <Field label={t.lessonTitle} invalid={!d.title.trim() && !!error}>
          <Input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} className="text-base font-semibold" />
        </Field>
        <Field label={t.monthField}>
          <Input type="number" min={1} max={60} value={d.month} onChange={(e) => setD({ ...d, month: Number(e.target.value) || 1 })} />
        </Field>
      </div>
      <Field label={t.content} hint={t.contentHint}>
        <span className="grid gap-3 lg:grid-cols-2">
          <Textarea rows={18} value={d.content} onChange={(e) => setD({ ...d, content: e.target.value })} className="font-mono text-[13px] leading-relaxed" />
          <span className="scrollbar-thin block max-h-[29rem] overflow-y-auto rounded-xl bg-white p-4 ring-1 ring-sand-200">
            <span className="mb-2 block text-xs font-semibold text-ink-muted uppercase">{t.preview}</span>
            <Markdown text={d.content} />
          </span>
        </span>
      </Field>
      <div className="space-y-2">
        <div className="text-sm font-medium text-ink-soft">{t.terms}</div>
        {d.terms.map((x, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,12rem)_1fr_auto] gap-2">
            <Input aria-label={t.term} placeholder={t.term} value={x.term} onChange={(e) => setTerm(i, { term: e.target.value })} className="font-mono" />
            <Input aria-label={t.definition} placeholder={t.definition} value={x.definition} onChange={(e) => setTerm(i, { definition: e.target.value })} />
            <Button variant="ghost" aria-label={t.removeTerm} className="px-3" onClick={() => setD({ ...d, terms: d.terms.filter((_, j) => j !== i) })}>
              <X className="size-4" aria-hidden />
            </Button>
          </div>
        ))}
        <Button size="sm" variant="secondary" onClick={() => setD({ ...d, terms: [...d.terms, { term: '', definition: '' }] })}>
          <Plus className="size-3.5" aria-hidden />
          {t.addTerm}
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {uz.common.cancel}
        </Button>
        <Button onClick={save} disabled={busy}>
          {busy ? uz.common.loading : uz.common.save}
        </Button>
      </div>
    </div>
  );
}

export default function CoursePlanPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const key = [`/admin/courses/${id}/plan`];
  const plan = useQuery({ queryKey: key, queryFn: () => api.get<CoursePlan>(`/admin/courses/${id}/plan`) });
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [importing, setImporting] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const lessons = plan.data?.lessons ?? [];
  const current = lessons.find((l) => l.id === selected) ?? null;
  const months = [...new Set(lessons.map((l) => l.month))];
  const numberOf = new Map(lessons.map((l, i) => [l.id, i + 1]));

  const create = useMutation({
    mutationFn: (month: number) => api.post<PlanLessonRow>(`/admin/courses/${id}/plan/lessons`, { month, title: t.newLessonTitle }),
    onSuccess: async (l) => {
      await refresh();
      setSelected(l.id);
      setEditing(true);
    },
    onError: (e) => alert(e.message),
  });
  const remove = useMutation({
    mutationFn: (lid: string) => api.delete(`/admin/plan-lessons/${lid}`),
    onSuccess: () => {
      setSelected(null);
      setEditing(false);
      refresh();
    },
    onError: (e) => alert(e.message),
  });
  const move = useMutation({
    mutationFn: ({ l, dir }: { l: PlanLessonRow; dir: -1 | 1 }) => {
      const ids = lessons.filter((x) => x.month === l.month).map((x) => x.id);
      const i = ids.indexOf(l.id);
      [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
      return api.post(`/admin/courses/${id}/plan/reorder`, { ids });
    },
    onSuccess: refresh,
    onError: (e) => alert(e.message),
  });

  async function onFile(f: File | undefined) {
    if (!f) return;
    setImporting(true);
    try {
      const drafts = await uploadFile<PlanLessonDraft[]>('/admin/plan/parse', f);
      if (confirm(t.importConfirm(drafts.length))) {
        await api.put(`/admin/courses/${id}/plan`, drafts);
        setSelected(null);
        await refresh();
      }
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setImporting(false);
      if (file.current) file.current.value = '';
    }
  }
  const mdTemplate = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([t.mdTemplate], { type: 'text/markdown' }));
    a.download = 'kurs-rejasi-shablon.md';
    a.click();
  };

  if (plan.isLoading) return <Spinner />;
  if (!plan.data) return <ErrorText>{plan.error?.message}</ErrorText>;

  return (
    <>
      <BackLink href="/admin/courses" label={uz.nav.courses} />
      <PageHeader
        title={`${t.title}: ${plan.data.course.name}`}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={mdTemplate}>
              <FileText className="size-3.5" aria-hidden />
              {t.templateMd}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => downloadFile('/admin/plan/template.xlsx', 'kurs-rejasi-shablon.xlsx').catch((e) => alert(e.message))}>
              <FileSpreadsheet className="size-3.5" aria-hidden />
              {t.templateXlsx}
            </Button>
            <input ref={file} type="file" accept=".md,.markdown,.txt,.xlsx" hidden onChange={(e) => onFile(e.target.files?.[0])} />
            <Button size="sm" disabled={importing} onClick={() => file.current?.click()} title={t.importHint}>
              <Upload className="size-3.5" aria-hidden />
              {importing ? t.importing : t.import}
            </Button>
          </>
        }
      />
      <p className="-mt-2 mb-4 text-sm text-ink-muted">
        {t.lessonsN(lessons.length)} · {t.importHint}
      </p>

      <div className="grid items-start gap-4 lg:grid-cols-[300px_1fr]">
        <Card className="scrollbar-thin space-y-4 p-3 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto">
          {months.map((m) => {
            const inMonth = lessons.filter((l) => l.month === m);
            return (
              <section key={m}>
                <div className="flex items-center justify-between px-2 pb-1">
                  <h2 className="text-base">{t.month(m)}</h2>
                  <Button variant="ghost" size="sm" className="size-7 px-0" aria-label={t.newLesson} onClick={() => create.mutate(m)}>
                    <Plus className="size-4" aria-hidden />
                  </Button>
                </div>
                <ol className="space-y-0.5">
                  {inMonth.map((l, i) => (
                    <li key={l.id} className="group flex items-center">
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(l.id);
                          setEditing(false);
                        }}
                        className={cx(
                          'flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm',
                          selected === l.id ? 'bg-brand-50 font-semibold text-brand-800' : 'text-ink-soft hover:bg-sand-100',
                        )}
                      >
                        <span className="w-6 shrink-0 font-mono text-xs text-ink-muted">{numberOf.get(l.id)}</span>
                        <span className="truncate">{l.title}</span>
                      </button>
                      <span className="flex opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                        <Button variant="ghost" size="sm" className="size-7 px-0" aria-label={t.moveUp} disabled={i === 0} onClick={() => move.mutate({ l, dir: -1 })}>
                          <ArrowUp className="size-3.5" aria-hidden />
                        </Button>
                        <Button variant="ghost" size="sm" className="size-7 px-0" aria-label={t.moveDown} disabled={i === inMonth.length - 1} onClick={() => move.mutate({ l, dir: 1 })}>
                          <ArrowDown className="size-3.5" aria-hidden />
                        </Button>
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            );
          })}
          <Button variant="secondary" size="sm" className="w-full" onClick={() => create.mutate((months.at(-1) ?? 0) + 1)} disabled={create.isPending}>
            <Plus className="size-3.5" aria-hidden />
            {t.newMonth}
          </Button>
        </Card>

        <Card className="min-h-[60vh] p-6 sm:p-10">
          {!current ? (
            <EmptyState text={lessons.length ? t.noLesson : t.empty} />
          ) : editing ? (
            <Editor
              key={current.id}
              initial={current}
              onCancel={() => setEditing(false)}
              onSave={async (d) => {
                await api.patch(`/admin/plan-lessons/${current.id}`, d);
                await refresh();
                setEditing(false);
              }}
            />
          ) : (
            <div className="mx-auto max-w-3xl">
              <div className="mb-6 flex justify-end gap-2">
                <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
                  <Pencil className="size-3.5" aria-hidden />
                  {uz.common.edit}
                </Button>
                <Button size="sm" variant="danger" onClick={() => confirm(t.confirmDelete) && remove.mutate(current.id)}>
                  <Trash2 className="size-3.5" aria-hidden />
                  {uz.common.delete}
                </Button>
              </div>
              <LessonView
                lesson={current}
                meta={
                  <>
                    <span>{t.month(current.month)}</span>·<span>{t.lesson(numberOf.get(current.id)!)}</span>
                  </>
                }
              />
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
