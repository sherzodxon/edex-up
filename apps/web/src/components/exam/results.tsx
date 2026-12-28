'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AiLoader, Rise, TypeText } from '../ai-motion';
import { Download, ExternalLink, Eye, RefreshCw, RotateCcw, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { formatDateTimeTashkent, isoToTashkentLocal, tashkentLocalToIso, uz, type ExamResults, type ExamStudentRow } from '@edex/shared';
import { api, downloadFile, openDownload } from '@/lib/api';
import { fullName } from '@/lib/options';
import { Badge, Button, Card, ErrorText, Field, Input, Modal, Skeleton, Textarea } from '../ui';
import { ReopenButton } from './reopen-button';
import { pct } from './status';
import { ask } from '@/components/feedback';

const t = uz.exam;

/** AI | ustoz | izoh yonma-yon. AI bahosi faqat taklif — ustoz tasdiqlagandagina hisobga olinadi. */
function ReviewModal({ data, row, base, onSaved, onClose, readOnly }: {
  data: ExamResults;
  row: ExamStudentRow;
  base: string;
  onSaved: (r: ExamResults) => void;
  onClose: () => void;
  readOnly: boolean;
}) {
  const s = row.submission!;
  const ai = s.aiResult;
  const aiOf = new Map(ai?.criteria.map((c) => [c.criterionId, c]));
  const [scores, setScores] = useState<Record<string, string>>(() =>
    Object.fromEntries(data.exam.criteria.map((c) => [c.id, String(s.teacherScores?.[c.id] ?? aiOf.get(c.id)?.score ?? '')])),
  );
  const [comment, setComment] = useState(s.teacherComment ?? '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const total = data.exam.criteria.reduce((sum, c) => sum + (Number(scores[c.id]) || 0), 0);

  async function call(fn: () => Promise<ExamResults>) {
    setBusy(true);
    setError(undefined);
    try {
      onSaved(await fn());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal wide title={`${t.review}: ${fullName(row.student)}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {s.aiStatus === 'PENDING' || s.aiStatus === 'RUNNING' ? (
            <AiLoader label={t.aiStatus[s.aiStatus]} />
          ) : (
            <Badge tone={s.aiStatus === 'DONE' ? 'green' : s.aiStatus === 'FAILED' ? 'red' : 'amber'}>{t.aiStatus[s.aiStatus]}</Badge>
          )}
          {s.approvedAt && <Badge tone="brand">{t.approved}</Badge>}
          <span className="text-sand-500">{`${t.submittedAt}: ${formatDateTimeTashkent(s.submittedAt)}`}</span>
          {s.url ? (
            <a href={s.url} target="_blank" rel="noreferrer noopener">
              <Button size="sm" variant="ghost">
                <ExternalLink className="size-4" aria-hidden />
                {t.openLink}
              </Button>
            </a>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => openDownload(`${base}/submissions/${s.id}/file-url`).catch((e) => setError(e.message))}>
              <Download className="size-4" aria-hidden />
              {t.downloadWork}
            </Button>
          )}
          {!readOnly && !s.url && !s.approvedAt && data.exam.aiReview && (s.aiStatus === 'FAILED' || s.aiStatus === 'DONE') && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => call(() => api.post<ExamResults>(`${base}/submissions/${s.id}/retry-ai`))}>
              <RefreshCw className="size-4" aria-hidden />
              {t.retryAi}
            </Button>
          )}
        </div>
        {s.url && <p className="text-sm break-all text-ink-muted">{`${s.url} — ${t.linkNoAi}`}</p>}
        {s.aiStatus === 'FAILED' && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700">{t.aiFailedHint}</p>}
        {s.aiTruncated && <p className="text-xs text-sand-500">{t.truncated}</p>}

        <div className="overflow-x-auto rounded-xl ring-1 ring-sand-200">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-sand-50 text-xs text-sand-500 uppercase">
              <tr>
                <th className="px-3 py-2 font-medium">{t.criterion}</th>
                <th className="px-3 py-2 text-center font-medium">{t.aiScore}</th>
                <th className="px-3 py-2 text-center font-medium">{t.teacherScore}</th>
                <th className="px-3 py-2 font-medium">{t.comment}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand-100">
              {data.exam.criteria.map((c) => {
                const a = aiOf.get(c.id);
                return (
                  <tr key={c.id} className="align-top">
                    <td className="px-3 py-2">
                      <div className="font-medium">{c.name}</div>
                      <div className="text-xs text-sand-500">{`${t.maxPoints}: ${c.maxPoints}`}</div>
                    </td>
                    <td className="px-3 py-2 text-center font-semibold text-ink-muted">{a ? a.score : uz.common.none}</td>
                    <td className="px-3 py-2">
                      <Input
                        aria-label={`${t.teacherScore}: ${c.name}`}
                        type="number"
                        min={0}
                        max={c.maxPoints}
                        disabled={readOnly}
                        className="w-20 text-center"
                        value={scores[c.id]}
                        onChange={(e) => setScores({ ...scores, [c.id]: e.target.value })}
                      />
                    </td>
                    <td className="px-3 py-2 text-xs text-ink-muted">{a?.comment ?? uz.common.none}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {ai && (
          <Card className="space-y-2 bg-sand-50 text-sm">
            <div className="flex items-center gap-1.5 font-semibold">
              <Sparkles className="size-4 text-brand-600" aria-hidden />
              {t.aiSummary}
            </div>
            <TypeText id={`exam:${s.id}:${s.submittedAt}`} text={ai.summary} />
            <Rise step={1} as="p" className="text-ink-muted">{`${t.mockupMatch}: ${ai.mockupMatch}`}</Rise>
            {ai.strengths.length > 0 && <Rise step={2} as="p" className="text-ink-muted">{`${t.strengths}: ${ai.strengths.join('; ')}`}</Rise>}
            {ai.weaknesses.length > 0 && <Rise step={3} as="p" className="text-ink-muted">{`${t.weaknesses}: ${ai.weaknesses.join('; ')}`}</Rise>}
          </Card>
        )}

        <Field label={t.comment}>
          <Textarea disabled={readOnly} value={comment} onChange={(e) => setComment(e.target.value)} />
        </Field>
        <ErrorText>{error}</ErrorText>
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold">{`${total} / 100`}</span>
          {!readOnly && (
            <Button
              disabled={busy}
              onClick={() =>
                call(() =>
                  api.post<ExamResults>(`${base}/submissions/${s.id}/approve`, {
                    scores: Object.fromEntries(Object.entries(scores).map(([k, v]) => [k, Number(v) || 0])),
                    comment: comment || null,
                  }),
                ).then(onClose)
              }
            >
              {t.approve}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

function RetakeModal({ url, row, onDone, onClose }: { url: string; row: ExamStudentRow; onDone: () => void; onClose: () => void }) {
  const [at, setAt] = useState(isoToTashkentLocal(new Date().toISOString()));
  const [error, setError] = useState<string>();
  return (
    <Modal title={`${t.grantRetake}: ${fullName(row.student)}`} onClose={onClose}>
      <div className="space-y-3">
        {row.retake.basis && <p className="text-sm text-ink-muted">{t.retakeBasis[row.retake.basis]}</p>}
        <Field label={t.retakeStart}>
          <Input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
        </Field>
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {uz.common.cancel}
          </Button>
          <Button
            onClick={() =>
              api
                .post(url, { studentId: row.student.id, startsAt: tashkentLocalToIso(at) })
                .then(onDone)
                .catch((e) => setError(e.message))
            }
          >
            <RotateCcw className="size-4" aria-hidden />
            {t.grantRetake}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/** Natijalar: ustoz (tasdiqlash, oflayn ball, yakunlash) va admin (faqat ko'rish + qayta topshirish). */
export function ResultsView({ examId, admin }: { examId: string; admin?: boolean }) {
  const qc = useQueryClient();
  const url = admin ? `/admin/exams/${examId}/results` : `/teacher/exams/${examId}/results`;
  const base = `/teacher/exams/${examId}`;
  const res = useQuery({ queryKey: [url], queryFn: () => api.get<ExamResults>(url), refetchInterval: 15_000 });
  const [review, setReview] = useState<string | null>(null);
  const [retake, setRetake] = useState<ExamStudentRow | null>(null);
  const [points, setPoints] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const set = (r: ExamResults) => qc.setQueryData([url], r);

  if (res.isLoading) return <Skeleton />;
  if (!res.data) return <ErrorText>{res.error?.message}</ErrorText>;
  const { exam, students } = res.data;
  const finished = exam.status === 'FINISHED';
  const hasTest = exam.kind === 'TEST' || exam.kind === 'MIXED';
  const hasProject = exam.kind === 'PROJECT' || exam.kind === 'MIXED';
  const offline = exam.kind === 'OFFLINE';
  const readOnly = !!admin || finished;
  const reviewRow = students.find((s) => s.submission?.id === review);

  async function call(fn: () => Promise<ExamResults>) {
    setBusy(true);
    setError(undefined);
    try {
      set(await fn());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const pointOf = (r: ExamStudentRow) => points[r.student.id] ?? (r.attempt?.points ?? '').toString();

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-muted">{finished ? t.status.FINISHED : admin ? '' : t.finalizeHint}</p>
        <div className="flex flex-wrap gap-2">
          {admin && (
            <Button size="sm" variant="ghost" onClick={() => downloadFile(`/admin/exams/${examId}/export`, 'natijalar.xlsx').catch((e) => setError(e.message))}>
              <Download className="size-4" aria-hidden />
              {t.exportExam}
            </Button>
          )}
          {offline && !readOnly && (
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() =>
                call(() =>
                  api.put<ExamResults>(`${base}/offline`, {
                    results: students.map((r) => ({ studentId: r.student.id, points: pointOf(r) === '' ? null : Number(pointOf(r)) })),
                  }),
                ).then(() => setPoints({}))
              }
            >
              {t.saveOffline}
            </Button>
          )}
          {!readOnly && (
            <Button size="sm" disabled={busy} onClick={() => ask(t.finalizeHint, () => call(() => api.post<ExamResults>(`${base}/finalize`)), { title: uz.common.confirmTitle, tone: 'primary', confirmLabel: t.finalize })}>
              {t.finalize}
            </Button>
          )}
        </div>
      </div>
      <ErrorText>{error}</ErrorText>

      <div className="relative overflow-x-auto rounded-(--radius-card) bg-white ring-1 ring-sand-200">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-sand-200 bg-sand-50 text-xs text-sand-500 uppercase">
            <tr>
              <th className="px-4 py-3 font-medium">{t.student}</th>
              {(hasTest || offline) && <th className="px-4 py-3 font-medium">{offline ? `${t.points} / ${exam.offlineScale ?? ''}` : t.testPart}</th>}
              {hasProject && <th className="px-4 py-3 font-medium">{t.projectPart}</th>}
              <th className="px-4 py-3 font-medium">{t.final}</th>
              {(admin || hasTest) && <th className="px-4 py-3 text-right font-medium">{t.retakes}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-sand-100">
            {students.map((r) => (
              <tr key={r.student.id} className="hover:bg-sand-50">
                <td className="px-4 py-3 font-medium">{fullName(r.student)}</td>
                {offline ? (
                  <td className="px-4 py-3">
                    <Input
                      aria-label={`${t.points}: ${fullName(r.student)}`}
                      type="number"
                      min={0}
                      max={exam.offlineScale ?? undefined}
                      disabled={readOnly}
                      className="w-24"
                      value={pointOf(r)}
                      onChange={(e) => setPoints({ ...points, [r.student.id]: e.target.value })}
                    />
                  </td>
                ) : (
                  hasTest && (
                    <td className="px-4 py-3">
                      {r.attempt?.finished ? (
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold">{pct(r.attempt.score)}</span>
                          {r.attempt.finishReason && !r.retake.openRetakeId && r.attempt.finishReason !== 'SUBMITTED' && (
                            <Badge tone={r.attempt.finishReason === 'VIOLATION' ? 'red' : 'slate'}>{t.finishReason[r.attempt.finishReason]}</Badge>
                          )}
                        </span>
                      ) : r.attempt ? (
                        <Badge tone="amber">{t.inProgress}</Badge>
                      ) : (
                        <span className="text-sand-500">{t.notStarted}</span>
                      )}
                      {!!r.attempt?.leaves && <div className="text-xs text-sand-500">{`${t.leaves}: ${r.attempt.leaves}`}</div>}
                    </td>
                  )
                )}
                {hasProject && (
                  <td className="px-4 py-3">
                    {r.submission ? (
                      <span className="flex flex-wrap items-center gap-1.5">
                        {r.submission.approvedAt ? (
                          <Badge tone="green">{`${t.approved}: ${pct(r.submission.score)}`}</Badge>
                        ) : (
                          <Badge tone={r.submission.aiStatus === 'FAILED' ? 'red' : 'amber'}>{t.aiStatus[r.submission.aiStatus] === uz.common.none ? t.unapproved : t.aiStatus[r.submission.aiStatus]}</Badge>
                        )}
                        <Button size="sm" variant="secondary" onClick={() => setReview(r.submission!.id)}>
                          <Eye className="size-4" aria-hidden />
                          {t.review}
                        </Button>
                      </span>
                    ) : (
                      <span className="text-sand-500">{t.noSubmission}</span>
                    )}
                  </td>
                )}
                <td className="px-4 py-3 font-semibold">{r.result?.absent ? <span className="font-normal text-sand-500">{t.absent}</span> : pct(r.result?.finalPercent)}</td>
                {(admin || hasTest) && (
                  <td className="px-4 py-3 text-right">
                    {r.retake.openRetakeId && !admin ? (
                      <Badge tone="brand">{t.reopened}</Badge>
                    ) : r.retake.openRetakeId ? (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          ask(
                            t.retakeCancel,
                            () =>
                              api
                                .delete(`/admin/exams/${examId}/retakes/${r.retake.openRetakeId}`)
                                .then(() => res.refetch())
                                .catch((e) => setError(e.message)),
                            { title: uz.common.confirmTitle, confirmLabel: uz.common.yes },
                          )
                        }
                      >
                        {t.retakeCancel}
                      </Button>
                    ) : r.retake.eligible ? (
                      <ReopenButton used={r.retake.used} adminOnly={r.retake.basis !== 'VIOLATION'} onClick={() => setRetake(r)} />
                    ) : (
                      <span className="text-xs text-sand-500" title={r.retake.reason}>
                        {t.retakeNotEligible}
                      </span>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {reviewRow && (
        <ReviewModal data={res.data} row={reviewRow} base={base} readOnly={readOnly} onSaved={set} onClose={() => setReview(null)} />
      )}
      {retake && (
        <RetakeModal
          url={`/${admin ? 'admin' : 'teacher'}/exams/${examId}/retakes`}
          row={retake}
          onClose={() => setRetake(null)}
          onDone={() => {
            setRetake(null);
            res.refetch();
          }}
        />
      )}
    </div>
  );
}
