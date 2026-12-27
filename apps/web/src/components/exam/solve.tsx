'use client';

import { AlertTriangle, ChevronLeft, ChevronRight, CircleCheck, CircleX, Clock, CloudOff, Download, ExternalLink, Link2, Lock } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { formatDateTimeTashkent, uz, type StudentExamView } from '@edex/shared';
import { api } from '@/lib/api';
import { FileButton } from '../lms/file-button';
import { Badge, Button, Card, cx, ErrorText, Input, Modal } from '../ui';
import { RichView } from './rich';
import { pct } from './status';
import { useExamLock } from './use-exam-lock';

const t = uz.exam;
const MAX_LEAVES = 3;
const LEAVE_DEBOUNCE_MS = 2000;

const fmt = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
};

/** Server soati bo'yicha qolgan vaqt (qurilma soati noto'g'ri bo'lsa ham). */
function useServerClock(serverNow: string) {
  const offset = useRef(new Date(serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => Date.now() + offset.current);
  useEffect(() => {
    offset.current = new Date(serverNow).getTime() - Date.now();
  }, [serverNow]);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + offset.current), 500);
    return () => clearInterval(id);
  }, []);
  return now;
}

/**
 * Test yechish: avtosaqlash (1 s kechikish, xato bo'lsa qayta urinish va qurilmada zaxira),
 * sahifadan chiqishni sanash (server ham sanaydi), vaqt tugasa avtomatik yakunlash.
 */
type SolverView = Pick<StudentExamView, 'serverNow' | 'deadline' | 'questions' | 'answers'> & { attempt?: { leaves: number } | null };

/** `base` — answers/submit/leave yo'llari va GET ko'rinish (oylik imtihon va Foundation testi bir xil) */
export function Solver<V>({ view, base, storeKey, onUpdate }: { view: SolverView; base: string; storeKey: string; onUpdate: (v: V) => void }) {
  const root = useRef<HTMLDivElement>(null);
  useExamLock(root);
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    try {
      return { ...view.answers, ...(JSON.parse(localStorage.getItem(storeKey) ?? '{}') as Record<string, string>) };
    } catch {
      return view.answers;
    }
  });
  const [save, setSave] = useState<'saved' | 'saving' | 'offline'>('saved');
  const [warning, setWarning] = useState<number | null>(null);
  const [leaves, setLeaves] = useState(view.attempt?.leaves ?? 0);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const dirty = useRef(false);
  const latest = useRef(answers);
  const finishing = useRef(false);
  const lastLeave = useRef(0);
  const now = useServerClock(view.serverNow);
  const left = view.deadline ? new Date(view.deadline).getTime() - now : Infinity;

  const flush = useCallback(async () => {
    if (!dirty.current || finishing.current) return;
    dirty.current = false;
    setSave('saving');
    try {
      await api.put(`${base}/answers`, { answers: latest.current });
      setSave('saved');
    } catch {
      dirty.current = true;
      setSave('offline');
    }
  }, [base]);

  // 1 s kechikish bilan saqlash; xato bo'lsa har 5 s qayta urinish
  useEffect(() => {
    const id = setTimeout(flush, 1000);
    return () => clearTimeout(id);
  }, [answers, flush]);
  useEffect(() => {
    const id = setInterval(flush, 5000);
    return () => clearInterval(id);
  }, [flush]);

  const finish = useCallback(
    async (reason: 'SUBMITTED' | 'TIME_UP') => {
      if (finishing.current) return;
      finishing.current = true;
      try {
        const v = await api.post<V>(`${base}/submit`, { answers: latest.current, reason });
        localStorage.removeItem(storeKey);
        onUpdate(v);
      } catch (e) {
        finishing.current = false;
        setError((e as Error).message);
      }
    },
    [base, storeKey, onUpdate],
  );

  useEffect(() => {
    if (left <= 0) finish('TIME_UP');
  }, [left, finish]);

  // Sahifadan chiqish: tab almashtirish yoki oynadan chiqish
  useEffect(() => {
    const onLeave = async () => {
      if (finishing.current || Date.now() - lastLeave.current < LEAVE_DEBOUNCE_MS) return;
      lastLeave.current = Date.now();
      try {
        const r = await api.post<{ leaves: number; finished: boolean }>(`${base}/leave`);
        if (r.finished) {
          finishing.current = true;
          localStorage.removeItem(storeKey);
          onUpdate(await api.get<V>(base));
        } else {
          setLeaves(r.leaves);
          setWarning(MAX_LEAVES - r.leaves);
        }
      } catch {
        /* tarmoq yo'q — server keyingi so'rovda baribir tekshiradi */
      }
    };
    const onVis = () => document.visibilityState === 'hidden' && onLeave();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', onLeave);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onLeave);
    };
  }, [base, storeKey, onUpdate]);

  function pick(qid: string, oid: string) {
    const next = { ...latest.current, [qid]: oid };
    latest.current = next;
    dirty.current = true;
    localStorage.setItem(storeKey, JSON.stringify(next));
    setAnswers(next);
  }

  const total = view.questions.length;
  const answered = view.questions.filter((q) => answers[q.id]).length;
  // ekranda bitta savol; sahifa yangilansa yoki test qayta ochilsa — birinchi javobsiz savoldan davom etadi
  const [index, setIndex] = useState(() => Math.max(0, view.questions.findIndex((q) => !answers[q.id])));
  const q = view.questions[index];
  function go(i: number) {
    setIndex(i);
    root.current?.scrollIntoView({ block: 'start' });
  }

  return (
    <div ref={root} className="space-y-4">
      <p className="flex items-center gap-2 text-sm font-medium text-ink-muted">
        <Lock className="size-4 shrink-0" aria-hidden />
        {t.lockedPage}
      </p>
      <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/90 px-4 py-3 ring-1 ring-sand-200 backdrop-blur">
        <span className={cx('inline-flex items-center gap-1.5 text-lg font-semibold tabular-nums', left < 5 * 60_000 && 'text-alert-600')}>
          <Clock className="size-5" aria-hidden />
          {fmt(left)}
        </span>
        <span className="text-sm text-ink-muted">{t.answered(answered, view.questions.length)}</span>
        <span className="inline-flex items-center gap-1.5 text-xs text-sand-500">
          {save === 'offline' && <CloudOff className="size-4 text-amber-600" aria-hidden />}
          {save === 'offline' ? t.offline : save === 'saving' ? t.saving : t.saved}
        </span>
        <Badge tone={leaves ? 'amber' : 'slate'}>{t.leaveCounter(leaves, MAX_LEAVES)}</Badge>
        <Button onClick={() => setConfirming(true)}>{t.submit}</Button>
      </div>
      <ErrorText>{error}</ErrorText>

      {total > 1 && (
        <nav aria-label={t.questionNav} className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto p-1">
          {view.questions.map((x, i) => (
            <button
              key={x.id}
              type="button"
              aria-label={t.questionState(i + 1, !!answers[x.id])}
              aria-current={i === index ? 'step' : undefined}
              onClick={() => go(i)}
              className={cx(
                'grid size-9 place-items-center rounded-lg text-sm font-semibold tabular-nums',
                answers[x.id] ? 'bg-brand-600 text-white' : 'bg-white text-ink-muted hover:bg-sand-50',
                i === index ? 'ring-2 ring-ink ring-offset-2' : answers[x.id] ? 'ring-1 ring-brand-600' : 'ring-1 ring-sand-200',
              )}
            >
              {i + 1}
            </button>
          ))}
        </nav>
      )}

      {q && (
        <Card key={q.id} className="font-test space-y-3">
          <div className="flex gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-sand-100 text-xs font-semibold">{index + 1}</span>
            <RichView content={q.content} className="min-w-0 flex-1" />
          </div>
          {q.imagePath && (
            <img src={`/api${q.imagePath}`} alt="" className="max-h-64 rounded-xl ring-1 ring-sand-200" />
          )}
          <div role="radiogroup" aria-label={t.questionOf(index + 1, total)} className="grid gap-2 sm:grid-cols-2">
            {q.options.map((o, j) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={answers[q.id] === o.id}
                onClick={() => pick(q.id, o.id)}
                className={cx(
                  'flex items-center gap-3 rounded-xl px-4 py-3 text-left ring-1 transition-colors',
                  answers[q.id] === o.id ? 'bg-brand-50 ring-2 ring-brand-500' : 'bg-white ring-sand-200 hover:bg-sand-50',
                )}
              >
                <span
                  className={cx(
                    'grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold',
                    answers[q.id] === o.id ? 'bg-brand-600 text-white' : 'bg-sand-100 text-ink-muted',
                  )}
                >
                  {'ABCD'[j]}
                </span>
                <RichView content={o.content} />
              </button>
            ))}
          </div>
        </Card>
      )}

      <div className="flex justify-between gap-2">
        <Button variant="secondary" keepLabel disabled={index === 0} onClick={() => go(index - 1)}>
          <ChevronLeft className="size-4" aria-hidden />
          {t.prevQuestion}
        </Button>
        {index < total - 1 ? (
          <Button keepLabel onClick={() => go(index + 1)}>
            {t.nextQuestion}
            <ChevronRight className="size-4" aria-hidden />
          </Button>
        ) : (
          <Button onClick={() => setConfirming(true)}>{t.submit}</Button>
        )}
      </div>

      {confirming && (
        <Modal title={t.submit} onClose={() => setConfirming(false)}>
          <p className="mb-4 text-sm text-ink-muted">{t.confirmSubmit}</p>
          <p className="mb-4 text-sm font-medium">{t.answered(answered, view.questions.length)}</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              {uz.common.cancel}
            </Button>
            <Button onClick={() => finish('SUBMITTED')}>{t.submit}</Button>
          </div>
        </Modal>
      )}
      {warning !== null && (
        <Modal title={t.leaveCounter(MAX_LEAVES - warning, MAX_LEAVES)} onClose={() => setWarning(null)}>
          <p className="mb-4 flex gap-2 rounded-xl bg-alert-50 p-3 text-sm font-medium text-alert-600">
            <AlertTriangle className="size-5 shrink-0" aria-hidden />
            {t.leaveWarning(warning)}
          </p>
          <div className="flex justify-end">
            <Button onClick={() => setWarning(null)}>{uz.common.close}</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/** Tugatilgan test: ball, sabab va (ochiq bo'lsa) savollar bo'yicha natija. To'g'ri javob ko'rsatilmaydi. */
export function TestOutcome({ view }: { view: StudentExamView }) {
  const a = view.attempt;
  if (!a?.finished) return null;
  const byId = new Map(view.review.questions?.map((r) => [r.id, r]));
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{t.testPart}</h2>
        <div className="flex items-center gap-2">
          {a.finishReason && <Badge tone={a.finishReason === 'VIOLATION' ? 'red' : 'slate'}>{t.finishReason[a.finishReason]}</Badge>}
          {a.score !== null && <span className="text-xl font-semibold">{pct(a.score)}</span>}
        </div>
      </div>
      {a.finishReason === 'VIOLATION' && <p className="rounded-xl bg-alert-50 p-3 text-sm text-alert-600">{`${t.violationEnded}. ${t.askReopen}`}</p>}
      {!view.review.open ? (
        <p className="text-sm text-sand-500">{t.reviewClosed}</p>
      ) : (
        <ol className="space-y-3">
          {view.questions.map((q, i) => {
            const r = byId.get(q.id);
            return (
              <li key={q.id} className="space-y-2 rounded-xl p-3 ring-1 ring-sand-200">
                <div className="flex gap-2">
                  {r?.isCorrect ? <CircleCheck className="size-5 shrink-0 text-brand-600" aria-hidden /> : <CircleX className="size-5 shrink-0 text-alert-600" aria-hidden />}
                  <span className="text-sm font-semibold">{i + 1}.</span>
                  <RichView content={q.content} className="text-sm" />
                </div>
                <ul className="grid gap-1.5 sm:grid-cols-2">
                  {q.options.map((o, j) => (
                    <li
                      key={o.id}
                      className={cx(
                        'flex gap-2 rounded-lg px-3 py-1.5 text-sm ring-1',
                        r?.selectedOptionId === o.id ? (r.isCorrect ? 'bg-brand-50 ring-brand-500' : 'bg-alert-50 ring-alert-500/40') : 'ring-sand-200',
                      )}
                    >
                      <span className="font-semibold text-sand-500">{'ABCD'[j]}</span>
                      <RichView content={o.content} />
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

function LinkForm({ examId, initial, onUpdate }: { examId: string; initial: string; onUpdate: (v: StudentExamView) => void }) {
  const [url, setUrl] = useState(initial);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      onUpdate(await api.post<StudentExamView>(`/student/exams/${examId}/project-link`, { url }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={send} className="space-y-1.5">
      <div className="text-xs font-medium text-ink-muted">{t.orLink}</div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder={t.linkPlaceholder} aria-label={t.sendLink} aria-invalid={!!error} />
        <Button type="submit" variant="secondary" disabled={busy || !url.trim()} className="shrink-0">
          <Link2 className="size-4" aria-hidden />
          {t.sendLink}
        </Button>
      </div>
      <p className="text-xs text-ink-muted">{t.linkNoAi}</p>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

export function ProjectPart({ view, onUpdate }: { view: StudentExamView; onUpdate: (v: StudentExamView) => void }) {
  const p = view.project;
  if (!p) return null;
  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">{t.projectPart}</h2>
      {p.task && <p className="text-sm whitespace-pre-wrap">{p.task}</p>}
      {p.mockupPath && (
        <img src={`/api${p.mockupPath}`} alt={t.mockup} className="max-h-[480px] rounded-xl ring-1 ring-sand-200" />
      )}
      <div className="flex flex-wrap gap-2">
        {p.figmaUrl && (
          <a href={p.figmaUrl} target="_blank" rel="noreferrer noopener">
            <Button size="sm" variant="secondary">
              <ExternalLink className="size-4" aria-hidden />
              Figma
            </Button>
          </a>
        )}
        {p.starterPath && (
          <Button size="sm" variant="secondary" onClick={() => (window.location.href = `/api${p.starterPath}`)}>
            <Download className="size-4" aria-hidden />
            {t.starterDownload}
          </Button>
        )}
      </div>
      {p.submission && (
        <p className="flex items-center gap-1.5 text-sm break-all text-ink-muted">
          {p.submission.url ? (
            <a href={p.submission.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-brand-700 hover:underline">
              <Link2 className="size-4 shrink-0" aria-hidden />
              {p.submission.url}
            </a>
          ) : (
            p.submission.fileName
          )}
          <span className="shrink-0">{`· ${formatDateTimeTashkent(p.submission.submittedAt)}`}</span>
        </p>
      )}
      {p.canUpload && (
        <>
          <FileButton
            variant="primary"
            label={p.submission ? t.reupload : t.uploadProject}
            accept=".zip,application/zip"
            maxBytes={p.maxZipMb * 1024 * 1024}
            endpoint={`/student/exams/${view.id}/project`}
            onDone={(v) => onUpdate(v as StudentExamView)}
          />
          <LinkForm examId={view.id} initial={p.submission?.url ?? ''} onUpdate={onUpdate} />
        </>
      )}
    </Card>
  );
}
