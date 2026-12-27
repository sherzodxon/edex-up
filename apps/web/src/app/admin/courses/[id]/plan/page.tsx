'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, FileSpreadsheet, FileText, Pencil, Plus, Sparkles, Trash2, Upload, Video } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { ApiError, matchLessons, uz, type CoursePlan, type EnrichedLesson, type PlanLessonDraft, type PlanLessonRow } from '@edex/shared';
import { AiLoader } from '@/components/ai-motion';
import { VideoPanel } from '@/components/lms/lesson-video';
import { LessonEditor } from '@/components/plan/lesson-editor';
import { LessonView } from '@/components/plan/lesson-view';
import { downloadPlanTemplate } from '@/components/plan/template';
import { BackLink, Button, Card, cx, EmptyState, ErrorText, Field, Input, PageHeader, Skeleton } from '@/components/ui';
import { api, downloadFile, uploadFile } from '@/lib/api';
import { ask, confirmDialog, toast } from '@/components/feedback';

const t = uz.plan;
/** Shundan qisqa konspekt «qisqa dars» hisoblanadi (hammasini boyitish tugmasi) */
const SHORT_CONTENT = 400;

export default function CoursePlanPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const key = [`/admin/courses/${id}/plan`];
  const plan = useQuery({ queryKey: key, queryFn: () => api.get<CoursePlan>(`/admin/courses/${id}/plan`) });
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);
  const stop = useRef(false);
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
    onError: toast.error,
  });
  const remove = useMutation({
    mutationFn: (lid: string) => api.delete(`/admin/plan-lessons/${lid}`),
    onSuccess: () => {
      setSelected(null);
      setEditing(false);
      refresh();
    },
    onError: toast.error,
  });
  const move = useMutation({
    mutationFn: ({ l, dir }: { l: PlanLessonRow; dir: -1 | 1 }) => {
      const ids = lessons.filter((x) => x.month === l.month).map((x) => x.id);
      const i = ids.indexOf(l.id);
      [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
      return api.post(`/admin/courses/${id}/plan/reorder`, { ids });
    },
    onSuccess: refresh,
    onError: toast.error,
  });

  async function onFile(f: File | undefined) {
    if (!f) return;
    setImporting(true);
    try {
      const drafts = await uploadFile<PlanLessonDraft[]>('/admin/plan/parse', f);
      const kept = new Set(matchLessons(lessons, drafts));
      const gone = lessons.filter((_, i) => !kept.has(i));
      const videos = gone.filter((l) => l.videoFile).length;
      const edits = gone.filter((l) => l.edits).length;
      const lost = videos + edits > 0;
      const message = [t.importConfirm(drafts.length), videos ? t.importVideosLost(videos) : '', edits ? t.importEditsLost(edits) : ''].filter(Boolean).join(' ');
      if (await confirmDialog({ message, tone: lost ? 'danger' : undefined, confirmLabel: t.import })) {
        await api.put(`/admin/courses/${id}/plan`, drafts);
        setSelected(null);
        await refresh();
      }
    } catch (e) {
      toast.error(e);
    } finally {
      setImporting(false);
      if (file.current) file.current.value = '';
    }
  }
  const short = lessons.filter((l) => l.content.trim().length < SHORT_CONTENT);
  /** Qisqa darslarni navbat bilan (bir vaqtda 3 ta) boyitib saqlaydi; to'xtatilsa boshlangani tugaydi. */
  async function enrichAll() {
    if (!(await confirmDialog({ message: t.enrichAllConfirm(short.length), confirmLabel: t.enrich }))) return;
    setEditing(false);
    stop.current = false;
    const queue = [...short];
    let ok = 0;
    let failed = 0;
    setBulk({ done: 0, total: queue.length });
    const worker = async () => {
      for (let l = queue.shift(); l && !stop.current; l = queue.shift()) {
        try {
          const r = await api.post<EnrichedLesson>(`/admin/courses/${id}/plan/enrich`, { title: l.title, content: l.content, terms: l.terms });
          await api.patch(`/admin/plan-lessons/${l.id}`, r);
          ok++;
        } catch (e) {
          failed++;
          // kalit yo'q yoki sessiya tugagan — davom etish befoyda
          if (e instanceof ApiError && [401, 403, 409].includes(e.status)) stop.current = true;
        }
        setBulk({ done: ok + failed, total: short.length });
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setBulk(null);
    await refresh();
    (failed ? toast.error : toast.success)(t.enrichAllDone(ok, failed));
  }

  if (plan.isLoading) return <Skeleton />;
  if (!plan.data) return <ErrorText>{plan.error?.message}</ErrorText>;

  return (
    <>
      <BackLink href="/admin/courses" label={uz.nav.courses} />
      <PageHeader
        title={`${t.title}: ${plan.data.course.name}`}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={downloadPlanTemplate}>
              <FileText className="size-3.5" aria-hidden />
              {t.templateMd}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => downloadFile('/admin/plan/template.xlsx', 'kurs-rejasi-shablon.xlsx').catch(toast.error)}>
              <FileSpreadsheet className="size-3.5" aria-hidden />
              {t.templateXlsx}
            </Button>
            <input ref={file} type="file" accept=".md,.markdown,.txt,.xlsx" hidden onChange={(e) => onFile(e.target.files?.[0])} />
            <Button size="sm" disabled={importing || !!bulk} onClick={() => file.current?.click()} title={t.importHint}>
              <Upload className="size-3.5" aria-hidden />
              {importing ? t.importing : t.import}
            </Button>
          </>
        }
      />
      <p className="-mt-2 mb-4 text-sm text-ink-muted">
        {lessons.length ? t.videosN(lessons.filter((l) => l.videoFile).length, lessons.length) : t.lessonsN(0)} · {t.importHint}
      </p>

      {plan.data.ownPlanGroups.length > 0 && (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{t.ownPlanGroups(plan.data.ownPlanGroups.join(', '))}</p>
      )}

      {bulk ? (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-brand-50 p-3 ring-1 ring-brand-500/30">
          <AiLoader label={t.enrichAllProgress(bulk.done, bulk.total)} className="mr-auto" />
          <Button size="sm" variant="secondary" onClick={() => (stop.current = true)}>
            {t.enrichStop}
          </Button>
        </div>
      ) : (
        plan.data.aiEnabled &&
        short.length > 0 && (
          <Button size="sm" variant="secondary" keepLabel className="mb-4" onClick={enrichAll}>
            <Sparkles className="size-3.5" aria-hidden />
            {t.enrichAll(short.length)}
          </Button>
        )
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[300px_1fr]">
        <Card className="space-y-4 p-3 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto">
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
                        {l.videoFile && <Video className="ml-auto size-3.5 shrink-0 text-brand-600" role="img" aria-label={t.hasVideo} />}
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
            <LessonEditor
              key={current.id}
              initial={current}
              enrichUrl={plan.data.aiEnabled ? `/admin/courses/${id}/plan/enrich` : undefined}
              head={(d, set) => (
                <Field label={t.monthField}>
                  <Input type="number" min={1} max={60} value={d.month} onChange={(e) => set({ ...d, month: Number(e.target.value) || 1 })} />
                </Field>
              )}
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
                <Button size="sm" variant="secondary" disabled={!!bulk} onClick={() => setEditing(true)}>
                  <Pencil className="size-3.5" aria-hidden />
                  {uz.common.edit}
                </Button>
                <Button size="sm" variant="danger" onClick={() => ask(t.confirmDelete, () => remove.mutate(current.id))}>
                  <Trash2 className="size-3.5" aria-hidden />
                  {uz.common.delete}
                </Button>
              </div>
              <VideoPanel key={current.id} video={current.videoFile} endpoint={`/admin/plan-lessons/${current.id}/video`} hint={t.videoHint} onDone={refresh} />
              <LessonView
                lesson={current}
                videoUrl={`/admin/plan-lessons/${current.id}/video-url`}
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
