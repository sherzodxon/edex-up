'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, CheckCircle2, Download, FileArchive, FileSpreadsheet, Image as ImageIcon, Library, ListChecks, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  EXAM_KINDS,
  formatBytes,
  isoToTashkentLocal,
  tashkentLocalToIso,
  uz,
  type ExamDetail,
  type ExamKind,
  type ExamQuestionRow,
  type FileMeta,
} from '@edex/shared';
import { api, downloadFile } from '@/lib/api';
import { FileButton } from '../lms/file-button';
import { Badge, Button, Card, cx, EmptyState, ErrorText, Field, Input, Select, Textarea, Toggle } from '../ui';
import { BankPicker } from './bank-picker';
import { ExcelImport } from './excel-import';
import { GenerateFromPlan } from './generate-from-plan';
import { QuestionForm } from './question-form';
import { RichView } from './rich';
import { ask, toast } from '@/components/feedback';

const t = uz.exam;
type Props = { exam: ExamDetail; onChange: (d: ExamDetail) => void };

function useAction(onChange: (d: ExamDetail) => void) {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<ExamDetail>) {
    setBusy(true);
    setError(undefined);
    try {
      onChange(await fn());
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { error, busy, run };
}

/** Rejalashtirish uchun nima qolgani (serverdagi tekshiruv bilan bir xil). tab — qayerda to'ldiriladi */
export function examSteps(e: ExamDetail): { label: string; done: boolean; tab: 'settings' | 'questions' | 'project' }[] {
  if (e.kind === 'OFFLINE') return [{ label: t.stepScale, done: !!e.offlineScale, tab: 'settings' }];
  const n = e.questions.length;
  return [
    ...(e.kind !== 'PROJECT' ? [{ label: t.stepQuestions(n, e.limit.min), done: n >= e.limit.min && n > 0 && (e.limit.max === null || n <= e.limit.max), tab: 'questions' as const }] : []),
    ...(e.kind !== 'TEST'
      ? [
          { label: t.stepTask, done: !!e.projectTask?.trim(), tab: 'project' as const },
          { label: t.stepCriteria, done: e.criteria.length > 0, tab: 'project' as const },
          { label: t.stepTemplate, done: !!(e.mockupFile || e.referenceFile), tab: 'project' as const },
        ]
      : []),
    { label: t.stepTimes, done: !!(e.startsAt && e.endsAt), tab: 'settings' },
  ];
}

export function ExamSteps({ exam, onOpen }: { exam: ExamDetail; onOpen: (tab: 'settings' | 'questions' | 'project') => void }) {
  if (!exam.editable || !['NOT_CREATED', 'DRAFT'].includes(exam.status)) return null;
  const steps = [...examSteps(exam), { label: t.stepSchedule, done: false, tab: 'settings' as const }];
  const next = steps.findIndex((x) => !x.done);
  return (
    <Card className="mb-4">
      <h2 className="mb-2 font-semibold">{t.steps}</h2>
      <ol className="space-y-1">
        {steps.map((x, i) => (
          <li key={x.label}>
            <button type="button" onClick={() => onOpen(x.tab)} className={cx('flex min-h-9 w-full items-center gap-2.5 rounded-lg text-left text-sm hover:text-brand-700', x.done ? 'text-ink-muted' : i === next && 'font-semibold')}>
              {x.done ? (
                <CheckCircle2 className="size-5 shrink-0 text-brand-600" aria-hidden />
              ) : (
                <span className={cx('grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold ring-1', i === next ? 'bg-brand-600 text-white ring-brand-600' : 'text-ink-muted ring-sand-300')}>{i + 1}</span>
              )}
              {x.label}
            </button>
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function LockedNote({ exam }: { exam: ExamDetail }) {
  if (exam.editable) return null;
  return (
    <p className="mb-4 flex items-center gap-2 rounded-xl bg-sand-100 p-3 text-sm text-ink-muted">
      <Lock className="size-4 shrink-0" aria-hidden />
      {exam.status === 'SCHEDULED' ? t.scheduledHint : t.locked}
    </p>
  );
}

// ---------------------------------------------------------------- Sozlamalar
export function SettingsTab({ exam, onChange }: Props) {
  const [f, setF] = useState({
    kind: exam.kind,
    title: exam.title ?? '',
    startsAt: isoToTashkentLocal(exam.startsAt),
    endsAt: isoToTashkentLocal(exam.endsAt),
    testWeight: String(exam.testWeight),
    offlineScale: exam.offlineScale ? String(exam.offlineScale) : '',
  });
  const a = useAction(onChange);
  const ro = !exam.editable;
  const base = `/teacher/exams/${exam.id}`;

  const save = () =>
    a.run(() =>
      api.patch<ExamDetail>(base, {
        kind: f.kind,
        title: f.title || null,
        startsAt: f.startsAt ? tashkentLocalToIso(f.startsAt) : null,
        endsAt: f.endsAt ? tashkentLocalToIso(f.endsAt) : null,
        testWeight: Number(f.testWeight) || 50,
        offlineScale: f.offlineScale ? Number(f.offlineScale) : null,
      }),
    );

  return (
    <Card className="space-y-4">
      <div className="space-y-1">
        <span className="text-sm font-medium text-ink-soft">{t.type}</span>
        <div role="radiogroup" className="grid gap-2 sm:grid-cols-4">
          {EXAM_KINDS.map((k: ExamKind) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={f.kind === k}
              disabled={ro}
              onClick={() => setF({ ...f, kind: k })}
              className={cx(
                'rounded-xl px-3 py-3 text-left text-sm font-medium ring-1 transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                f.kind === k ? 'bg-brand-50 text-brand-700 ring-brand-500' : 'bg-white ring-sand-200 hover:bg-sand-50',
              )}
            >
              {t.kind[k]}
            </button>
          ))}
        </div>
      </div>
      <Field label={t.nameLabel}>
        <Input disabled={ro} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={t.title} />
      </Field>
      {f.kind !== 'OFFLINE' ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t.startsAt}>
            <Input disabled={ro} type="datetime-local" value={f.startsAt} onChange={(e) => setF({ ...f, startsAt: e.target.value })} />
          </Field>
          <Field label={t.endsAt} hint={t.monthOnly}>
            <Input disabled={ro} type="datetime-local" value={f.endsAt} onChange={(e) => setF({ ...f, endsAt: e.target.value })} />
          </Field>
        </div>
      ) : (
        <Field label={t.offlineScale}>
          <Input disabled={ro} type="number" min={2} value={f.offlineScale} onChange={(e) => setF({ ...f, offlineScale: e.target.value })} />
        </Field>
      )}
      {f.kind === 'MIXED' && (
        <Field label={t.testWeight} hint={t.testWeightHint}>
          <Input disabled={ro} type="number" min={1} max={99} value={f.testWeight} onChange={(e) => setF({ ...f, testWeight: e.target.value })} />
        </Field>
      )}
      <ErrorText>{a.error}</ErrorText>
      <div className="flex flex-wrap justify-end gap-2">
        {exam.status === 'SCHEDULED' && (
          <Button variant="secondary" disabled={a.busy} onClick={() => a.run(() => api.post<ExamDetail>(`${base}/unschedule`))}>
            {t.unschedule}
          </Button>
        )}
        {exam.editable && (
          <>
            <Button variant="secondary" disabled={a.busy} onClick={save}>
              {uz.common.save}
            </Button>
            {exam.status !== 'SCHEDULED' && (
              // vaqt va shkala shu formada — ular saqlashda tekshiriladi; qolgani tayyor bo'lsin
              <Button disabled={a.busy || (f.kind === exam.kind && examSteps(exam).some((x) => !x.done && x.tab !== 'settings'))} onClick={async () => (await save()) && a.run(() => api.post<ExamDetail>(`${base}/schedule`))}>
                {t.schedule}
              </Button>
            )}
          </>
        )}
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- Savollar
/** Test tuzilmasi: nechta savol qaysi mavzudan (admin va ustoz uchun). */
function TopicSummary({ questions }: { questions: ExamQuestionRow[] }) {
  if (!questions.some((q) => q.topic)) return null;
  const counts = new Map<string, number>();
  for (const q of questions) counts.set(q.topic ?? t.noTopic, (counts.get(q.topic ?? t.noTopic) ?? 0) + 1);
  return (
    <Card className="space-y-2">
      <h3 className="text-sm font-semibold text-ink-soft">{t.byTopic}</h3>
      <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        {[...counts].map(([k, v]) => (
          <li key={k} className="flex justify-between gap-3">
            <span className="truncate">{k}</span>
            <span className="font-mono text-ink-muted">{v}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function QuestionCard({ q, i, n, exam, a, onEdit }: { q: ExamQuestionRow; i: number; n: number; exam: ExamDetail; a: ReturnType<typeof useAction>; onEdit: () => void }) {
  const base = `/teacher/exams/${exam.id}/questions`;
  const ids = exam.questions.map((x) => x.id);
  const move = (d: -1 | 1) => {
    const next = [...ids];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    return a.run(() => api.post<ExamDetail>(`${base}/reorder`, { ids: next }));
  };
  return (
    <Card className="space-y-3">
      <div className="flex items-start gap-3">
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-sand-100 text-xs font-semibold">{i + 1}</span>
        <div className="min-w-0 flex-1 space-y-1">
          {q.topic && <Badge tone="slate">{q.topic}</Badge>}
          <RichView content={q.content} className="text-sm" />
        </div>
        {exam.editable && (
          <div className="flex shrink-0 gap-0.5">
            <Button size="sm" variant="ghost" className="size-8 px-0" aria-label={t.moveUp} disabled={i === 0 || a.busy} onClick={() => move(-1)}>
              <ArrowUp className="size-4" aria-hidden />
            </Button>
            <Button size="sm" variant="ghost" className="size-8 px-0" aria-label={t.moveDown} disabled={i === n - 1 || a.busy} onClick={() => move(1)}>
              <ArrowDown className="size-4" aria-hidden />
            </Button>
            <Button size="sm" variant="ghost" className="size-8 px-0" aria-label={uz.common.edit} onClick={onEdit}>
              <Pencil className="size-4" aria-hidden />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="size-8 px-0 text-alert-600"
              aria-label={uz.common.delete}
              onClick={() => ask(uz.common.confirmDelete, () => a.run(() => api.delete<ExamDetail>(`${base}/${q.id}`)))}
            >
              <Trash2 className="size-4" aria-hidden />
            </Button>
          </div>
        )}
      </div>
      {q.imagePath && (
        <img src={`/api${q.imagePath}`} alt="" className="ml-10 max-h-48 rounded-xl ring-1 ring-sand-200" />
      )}
      <ul className="ml-10 grid gap-1.5 sm:grid-cols-2">
        {q.options.map((o, j) => (
          <li key={o.id} className={cx('flex gap-2 rounded-xl px-3 py-2 text-sm ring-1', o.isCorrect ? 'bg-brand-50 ring-brand-500' : 'ring-sand-200')}>
            <span className="font-semibold text-sand-500">{'ABCD'[j]}</span>
            <RichView content={o.content} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function QuestionsTab({ exam, onChange }: Props) {
  const [editing, setEditing] = useState<ExamQuestionRow | 'new' | null>(null);
  const [modal, setModal] = useState<'bank' | 'excel' | 'plan' | null>(null);
  const [note, setNote] = useState<string>();
  const a = useAction(onChange);
  const n = exam.questions.length;
  const bad = n < exam.limit.min || (exam.limit.max !== null && n > exam.limit.max);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone={bad ? 'amber' : 'green'}>{t.count(n, exam.limit.min, exam.limit.max)}</Badge>
        <div className="flex flex-wrap gap-2 max-sm:grid max-sm:w-full max-sm:grid-cols-2">
          <Button
            size="sm"
            variant="ghost"
            keepLabel
            disabled={!n}
            onClick={() => downloadFile(`/teacher/exams/${exam.id}/excel/export`, 'savollar.xlsx').catch(toast.error)}
          >
            <Download className="size-4" aria-hidden />
            {t.exportExcel}
          </Button>
          {exam.editable && (
            <>
              <Button size="sm" variant="secondary" keepLabel onClick={() => setModal('excel')}>
                <FileSpreadsheet className="size-4" aria-hidden />
                {t.importExcel}
              </Button>
              <Button size="sm" variant="secondary" keepLabel onClick={() => setModal('bank')}>
                <Library className="size-4" aria-hidden />
                {t.fromBank}
              </Button>
              <Button size="sm" variant={n ? 'secondary' : 'primary'} keepLabel onClick={() => setModal('plan')}>
                <ListChecks className="size-4" aria-hidden />
                {t.fromTopics}
              </Button>
              <Button size="sm" variant={n ? 'primary' : 'secondary'} keepLabel onClick={() => setEditing('new')}>
                <Plus className="size-4" aria-hidden />
                {t.addQuestion}
              </Button>
            </>
          )}
        </div>
      </div>
      <ErrorText>{a.error}</ErrorText>
      {note && <p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{note}</p>}
      <TopicSummary questions={exam.questions} />
      {n === 0 && <EmptyState icon={ListChecks} text={t.noQuestions} hint={exam.editable ? t.noQuestionsHint : undefined} />}
      {exam.questions.map((q, i) => (
        <QuestionCard key={q.id} q={q} i={i} n={n} exam={exam} a={a} onEdit={() => setEditing(q)} />
      ))}
      {editing && (
        <QuestionForm
          examId={exam.id}
          question={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(d) => {
            onChange(d);
            setEditing(null);
          }}
        />
      )}
      {modal === 'bank' && (
        <BankPicker
          examId={exam.id}
          onClose={() => setModal(null)}
          onDone={(d) => {
            onChange(d);
            setModal(null);
          }}
        />
      )}
      {modal === 'plan' && (
        <GenerateFromPlan
          exam={exam}
          onClose={() => setModal(null)}
          onDone={(d, msg) => {
            onChange(d);
            setNote(msg);
            setModal(null);
          }}
        />
      )}
      {modal === 'excel' && (
        <ExcelImport
          commitUrl={`/teacher/exams/${exam.id}/excel/commit`}
          onClose={() => setModal(null)}
          onDone={(d) => {
            onChange(d as ExamDetail);
            setModal(null);
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Loyiha
type Crit = { name: string; description: string; maxPoints: string };
type Template = { id: string; name: string; criteria: { name: string; description?: string | null; maxPoints: number }[] };

function FileSlot({ exam, slot, label, file, accept, maxMb, a, onChange }: {
  exam: ExamDetail;
  slot: 'mockup' | 'reference' | 'starter';
  label: string;
  file: FileMeta | null;
  accept: string;
  maxMb: number;
  a: ReturnType<typeof useAction>;
  onChange: (d: ExamDetail) => void;
}) {
  const Icon = slot === 'mockup' ? ImageIcon : FileArchive;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2.5 ring-1 ring-sand-200">
      <div className="flex min-w-0 items-center gap-2">
        <Icon className="size-4 shrink-0 text-ink-muted" aria-hidden />
        <div className="min-w-0">
          <div className="text-sm font-medium">{label}</div>
          {file && <div className="truncate text-xs text-sand-500">{`${file.originalName} · ${formatBytes(file.size)}`}</div>}
        </div>
      </div>
      {exam.editable && (
        <div className="flex gap-1">
          <FileButton
            label={file ? t.reupload : t.upload}
            accept={accept}
            maxBytes={maxMb * 1024 * 1024}
            endpoint={`/teacher/exams/${exam.id}/files/${slot}`}
            onDone={(d) => onChange(d as ExamDetail)}
          />
          {file && (
            <Button size="sm" variant="ghost" onClick={() => a.run(() => api.delete<ExamDetail>(`/teacher/exams/${exam.id}/files/${slot}`))}>
              {t.removeFile}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export function ProjectTab({ exam, onChange }: Props) {
  const ro = !exam.editable;
  const base = `/teacher/exams/${exam.id}`;
  const [f, setF] = useState({ projectTask: exam.projectTask ?? '', figmaUrl: exam.figmaUrl ?? '', aiReview: exam.aiReview, maxZipMb: String(exam.maxZipMb) });
  const [crit, setCrit] = useState<Crit[]>(
    exam.criteria.length ? exam.criteria.map((c) => ({ name: c.name, description: c.description ?? '', maxPoints: String(c.maxPoints) })) : [{ name: '', description: '', maxPoints: '100' }],
  );
  const [tplName, setTplName] = useState('');
  const a = useAction(onChange);
  const c = useAction(onChange);
  const templates = useQuery({ queryKey: ['/teacher/exams/criteria-templates'], queryFn: () => api.get<Template[]>('/teacher/exams/criteria-templates') });
  const sum = crit.reduce((s, x) => s + (Number(x.maxPoints) || 0), 0);

  const setRow = (i: number, patch: Partial<Crit>) => setCrit((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <div className="space-y-4">
      <Card className="space-y-4">
        <Field label={t.task}>
          <Textarea rows={6} disabled={ro} value={f.projectTask} onChange={(e) => setF({ ...f, projectTask: e.target.value })} />
        </Field>
        <Field label={t.figma} hint={t.figmaHint}>
          <Input disabled={ro} type="url" value={f.figmaUrl} onChange={(e) => setF({ ...f, figmaUrl: e.target.value })} placeholder="https://www.figma.com/..." />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Toggle disabled={ro} checked={f.aiReview} onChange={(v) => setF({ ...f, aiReview: v })} label={t.aiReview} description={t.aiReviewHint} />
          <Field label={t.maxZip}>
            <Input disabled={ro} type="number" min={1} max={100} value={f.maxZipMb} onChange={(e) => setF({ ...f, maxZipMb: e.target.value })} />
          </Field>
        </div>
        <ErrorText>{a.error}</ErrorText>
        {!ro && (
          <div className="flex justify-end">
            <Button
              disabled={a.busy}
              onClick={() => a.run(() => api.patch<ExamDetail>(base, { projectTask: f.projectTask || null, figmaUrl: f.figmaUrl, aiReview: f.aiReview, maxZipMb: Number(f.maxZipMb) || 10 }))}
            >
              {uz.common.save}
            </Button>
          </div>
        )}
      </Card>

      <Card className="space-y-2">
        <FileSlot exam={exam} slot="mockup" label={t.mockup} file={exam.mockupFile} accept="image/png,image/jpeg" maxMb={10} a={a} onChange={onChange} />
        <FileSlot exam={exam} slot="reference" label={t.reference} file={exam.referenceFile} accept=".zip,application/zip" maxMb={50} a={a} onChange={onChange} />
        <FileSlot exam={exam} slot="starter" label={t.starter} file={exam.starterFile} accept=".zip,application/zip" maxMb={50} a={a} onChange={onChange} />
      </Card>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{t.criteria}</h3>
          {!ro && !!templates.data?.length && (
            <Select
              aria-label={t.useTemplate}
              className="sm:max-w-64"
              value=""
              onChange={(e) => {
                const tpl = templates.data?.find((x) => x.id === e.target.value);
                if (tpl) setCrit(tpl.criteria.map((x) => ({ name: x.name, description: x.description ?? '', maxPoints: String(x.maxPoints) })));
              }}
            >
              <option value="">{t.useTemplate}</option>
              {templates.data.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Select>
          )}
        </div>
        {crit.map((x, i) => (
          <div key={i} className="grid gap-2 rounded-xl p-3 ring-1 ring-sand-200 sm:grid-cols-[1fr_1.5fr_7rem_auto]">
            <Input disabled={ro} aria-label={t.criterion} placeholder={t.criterion} value={x.name} onChange={(e) => setRow(i, { name: e.target.value })} />
            <Input disabled={ro} aria-label={uz.lms.description} placeholder={uz.lms.description} value={x.description} onChange={(e) => setRow(i, { description: e.target.value })} />
            <Input disabled={ro} aria-label={t.maxPoints} type="number" min={1} max={100} value={x.maxPoints} onChange={(e) => setRow(i, { maxPoints: e.target.value })} />
            {!ro && (
              <Button variant="ghost" className="px-3 text-alert-600" aria-label={uz.common.delete} disabled={crit.length === 1} onClick={() => setCrit((r) => r.filter((_, j) => j !== i))}>
                <Trash2 className="size-4" aria-hidden />
              </Button>
            )}
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge tone={sum === 100 ? 'green' : 'red'}>{t.sum(sum)}</Badge>
          {!ro && (
            <Button size="sm" variant="secondary" onClick={() => setCrit((r) => [...r, { name: '', description: '', maxPoints: '10' }])}>
              <Plus className="size-4" aria-hidden />
              {t.addCriterion}
            </Button>
          )}
        </div>
        {!ro && (
          <div className="flex flex-wrap items-end gap-2 border-t border-sand-100 pt-3">
            <Field label={t.templateName}>
              <Input value={tplName} onChange={(e) => setTplName(e.target.value)} />
            </Field>
            <Button
              disabled={c.busy}
              onClick={async () => {
                const ok = await c.run(() =>
                  api.put<ExamDetail>(`${base}/criteria`, {
                    criteria: crit.map((x) => ({ name: x.name, description: x.description || null, maxPoints: Number(x.maxPoints) || 0 })),
                    saveAsTemplate: tplName.trim() || null,
                  }),
                );
                if (ok && tplName.trim()) {
                  setTplName('');
                  templates.refetch();
                }
              }}
            >
              {t.saveCriteria}
            </Button>
          </div>
        )}
        <ErrorText>{c.error}</ErrorText>
      </Card>
    </div>
  );
}
