'use client';

import { CalendarClock, ClipboardList, Compass, Library, Play, RotateCcw, Save, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  formatDateOnly,
  formatDateTimeTashkent,
  isoToTashkentLocal,
  pollUntil,
  tashkentLocalToIso,
  uz,
  type FoundationResult,
  type FoundationStaffView,
  type FoundationStudentView,
} from '@edex/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ask, toast } from '../feedback';
import { ReopenButton } from '../exam/reopen-button';
import { Solver } from '../exam/solve';
import { useLms } from '../lms/use-lms';
import { DateInput } from '../pickers';
import { Badge, Button, Card, cx, EmptyState, ErrorText, Field, Skeleton } from '../ui';

const t = uz.foundation;
const VERDICT_TONE = { PASSED: 'green', CONDITIONAL: 'amber', FAILED: 'red' } as const;
const pct = (n: number | null) => (n === null ? uz.common.none : `${n}%`);

export function VerdictBadge({ r }: { r: FoundationResult }) {
  return r.verdict ? <Badge tone={VERDICT_TONE[r.verdict]}>{t.verdict[r.verdict]}</Badge> : null;
}
const tracksText = (r: FoundationResult) => (r.verdict === 'FAILED' ? uz.common.none : r.tracks.map((x) => t.section[x]).join(', '));

/** Bo'limlar bo'yicha foiz — gorizontal chiziqlar */
function SectionBars({ r }: { r: FoundationResult }) {
  const rows = [
    ['LITERACY', r.literacy],
    ['PROGRAMMING', r.programming],
    ['CYBER', r.cyber],
  ] as const;
  return (
    <ul className="space-y-2.5">
      {rows.map(([s, v]) => (
        <li key={s}>
          <div className="mb-1 flex justify-between text-sm">
            <span className="text-ink-soft">{t.section[s]}</span>
            <span className="font-semibold tabular-nums">{pct(v)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-sand-100" role="presentation">
            <div className={cx('h-full rounded-full', (v ?? 0) >= 70 ? 'bg-brand-600' : 'bg-sand-400')} style={{ width: `${v ?? 0}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function FoundationTab({ groupId, staff }: { groupId: string; staff: boolean }) {
  return staff ? <StaffView groupId={groupId} /> : <FoundationExamView base={`/groups/${groupId}/foundation`} />;
}

// ---------- Ustoz / admin ----------

function StaffView({ groupId }: { groupId: string }) {
  const { user } = useAuth();
  // yechayotganlar bo'lsa ro'yxat o'zi yangilanadi
  const q = useLms<FoundationStaffView>(groupId, '/foundation', true, (d) => !!d?.students.some((x) => x.inProgress));
  if (q.isLoading) return <Skeleton kind="detail" />;
  if (!q.data) return <ErrorText>{q.error?.message}</ErrorText>;
  const v = q.data;
  const reopen = ({ student, reopen: r }: FoundationStaffView['students'][number]) =>
    ask(
      uz.exam.confirmReopen(`${student.firstName} ${student.lastName}`, Math.ceil((r?.leftMs ?? 0) / 60_000)),
      () =>
        api
          .post(`/groups/${groupId}/foundation/students/${student.id}/reopen`)
          .then(() => {
            toast.success(uz.exam.reopened);
            q.refresh();
          })
          .catch(toast.error),
      { title: uz.exam.grantRetake, tone: 'primary', confirmLabel: uz.exam.grantRetake },
    );
  const bankHref = user?.role === 'ADMIN' ? '/admin/foundation/bank' : '/teacher/foundation';
  return (
    <div className="space-y-4">
      <WindowForm groupId={groupId} view={v} onSaved={q.refresh} />
      <div className="flex justify-end">
        <Link href={bankHref}>
          <Button variant="secondary" size="sm">
            <Library className="size-4" aria-hidden />
            {t.bankOpen}
          </Button>
        </Link>
      </div>
      {v.students.length === 0 ? (
        <EmptyState icon={ClipboardList} text={uz.common.empty} />
      ) : (
        <div className="overflow-x-auto rounded-(--radius-card) bg-white ring-1 ring-sand-200">
          <table className="w-full text-left text-sm sm:min-w-[720px]">
            <thead className="border-b border-sand-200 bg-sand-50 text-xs text-sand-500 uppercase">
              <tr>
                <th className="px-4 py-3 font-medium">{t.student}</th>
                <th className="px-4 py-3 text-right font-medium max-sm:hidden">{t.section.LITERACY}</th>
                <th className="px-4 py-3 text-right font-medium max-sm:hidden">{t.section.PROGRAMMING}</th>
                <th className="px-4 py-3 text-right font-medium max-sm:hidden">{t.section.CYBER}</th>
                <th className="px-4 py-3 text-right font-medium">{t.total}</th>
                <th className="px-4 py-3 font-medium">{t.verdictCol}</th>
                <th className="px-4 py-3 font-medium max-sm:hidden">{t.track}</th>
                <th className="px-4 py-3 text-right font-medium max-sm:hidden">{t.attemptsCol}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand-100">
              {v.students.map((row) => {
                const { student, attempts, inProgress, result: r } = row;
                return (
                <tr key={student.id} className="hover:bg-sand-50">
                  <td className="px-4 py-3 font-medium">{`${student.firstName} ${student.lastName}`}</td>
                  <td className="px-4 py-3 text-right tabular-nums max-sm:hidden">{r ? pct(r.literacy) : ''}</td>
                  <td className="px-4 py-3 text-right tabular-nums max-sm:hidden">{r ? pct(r.programming) : ''}</td>
                  <td className="px-4 py-3 text-right tabular-nums max-sm:hidden">{r ? pct(r.cyber) : ''}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{r ? pct(r.total) : ''}</td>
                  <td className="px-4 py-3">
                    {inProgress ? <Badge tone="brand">{t.inProgress}</Badge> : r ? <VerdictBadge r={r} /> : <span className="text-sand-500">{t.notTaken}</span>}
                    {row.reopen && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <Badge tone="red">{uz.exam.finishReason.VIOLATION}</Badge>
                        <ReopenButton used={row.reopen.used} onClick={() => reopen(row)} />
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 max-sm:hidden">{r ? tracksText(r) : ''}</td>
                  <td className="px-4 py-3 text-right tabular-nums max-sm:hidden">{attempts}</td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function WindowForm({ groupId, view, onSaved }: { groupId: string; view: FoundationStaffView; onSaved: () => void }) {
  const [startsAt, setStartsAt] = useState(isoToTashkentLocal(view.exam?.startsAt));
  const [endsAt, setEndsAt] = useState(isoToTashkentLocal(view.exam?.endsAt));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const hasAttempts = view.students.some((s) => s.attempts > 0);

  async function save() {
    setBusy(true);
    setError(undefined);
    try {
      await api.put(`/groups/${groupId}/foundation`, { startsAt: tashkentLocalToIso(startsAt), endsAt: tashkentLocalToIso(endsAt) });
      toast.success(uz.common.saved);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const remove = () =>
    ask(t.confirmRemove, async () => {
      try {
        await api.delete(`/groups/${groupId}/foundation`);
        setStartsAt('');
        setEndsAt('');
        onSaved();
      } catch (e) {
        toast.error(e);
      }
    });

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2">
        <CalendarClock className="size-5 text-brand-600" aria-hidden />
        <h2 className="font-semibold">{t.window}</h2>
      </div>
      <p className="text-sm text-ink-muted">{view.exam ? `${formatDateTimeTashkent(view.exam.startsAt)} – ${formatDateTimeTashkent(view.exam.endsAt)}` : t.windowHint}</p>
      <p className={cx('text-sm font-medium', view.lessons.done >= 12 ? 'text-brand-700' : 'text-amber-700')}>
        {t.lessonsProgress(view.lessons.done)}
        {view.lessons.done < 12 && view.lessons.at && ` · ${t.lessonsReadyAt(formatDateOnly(view.lessons.at))}`}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t.startsAt}>
          <DateInput type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} aria-label={t.startsAt} />
        </Field>
        <Field label={t.endsAt}>
          <DateInput type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} aria-label={t.endsAt} />
        </Field>
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap justify-end gap-2">
        {view.exam && !hasAttempts && (
          <Button variant="danger" size="sm" onClick={remove}>
            <Trash2 className="size-4" aria-hidden />
            {t.removeWindow}
          </Button>
        )}
        <Button size="sm" disabled={busy || !startsAt || !endsAt} onClick={save}>
          <Save className="size-4" aria-hidden />
          {t.saveWindow}
        </Button>
      </div>
    </Card>
  );
}

// ---------- O'quvchi ----------

/** `base` — guruh testi (/groups/:gid/foundation) yoki guruhsiz imtihon (/student/foundation) */
export function FoundationExamView({ base }: { base: string }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: [base],
    queryFn: () => api.get<FoundationStudentView>(base),
    // qoidabuzarlik bilan yopilgan: ustoz qayta ochsa, test shu yerda davom etadi
    refetchInterval: ({ state: { data: d } }) => {
      if (!d || d.current) return false;
      if (d.result?.finishReason === 'VIOLATION') return 4000;
      return d.canStart && !d.canStart.ok ? pollUntil(d.canStart.at, d.serverNow) : false;
    },
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (q.isLoading) return <Skeleton kind="detail" />;
  if (!q.data) return <ErrorText>{q.error?.message}</ErrorText>;
  const v = q.data;
  const set = (d: FoundationStudentView) => qc.setQueryData([base], d);
  if (!v.exam) return <EmptyState icon={Compass} text={uz.foundation.errNoExam} />;

  if (v.current)
    return (
      <Solver<FoundationStudentView>
        view={{ serverNow: v.serverNow, deadline: v.current.deadline, questions: v.current.questions, answers: v.current.answers, attempt: { leaves: v.current.leaves } }}
        base={base}
        storeKey={`foundation:${base}:${v.current.number}`}
        onUpdate={set}
      />
    );

  async function start() {
    setBusy(true);
    setError(undefined);
    try {
      set(await api.post<FoundationStudentView>(`${base}/start`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const can = v.canStart;
  const r = v.result;
  return (
    <div className="space-y-4">
      {r && <ResultCard r={r} attempts={v.attempts ?? []} />}
      {r && can && !can.ok && can.reason === 'wait' && can.at && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{t.retakeAt(formatDateTimeTashkent(can.at))}</p>
      )}
      {(!r || can?.ok) && (
        <Card className="space-y-3">
          <h2 className="font-semibold">{uz.foundation.title}</h2>
          <p className="text-sm">{r ? t.retakeNow : t.intro}</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink-muted">
            {t.rules.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <p className="text-xs text-sand-500">{`${formatDateTimeTashkent(v.exam.startsAt)} – ${formatDateTimeTashkent(v.exam.endsAt)}`}</p>
          <ErrorText>{error}</ErrorText>
          {can?.ok ? (
            <Button keepLabel disabled={busy} onClick={start}>
              {can.number === 2 ? <RotateCcw className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
              {can.number === 2 ? t.startRetake : t.start}
            </Button>
          ) : (
            can && (
              <p className="text-sm font-medium text-ink-soft">
                {can.reason === 'notOpen' && can.at ? t.opensAt(formatDateTimeTashkent(can.at)) : can.reason === 'closed' ? t.errClosed : null}
              </p>
            )
          )}
        </Card>
      )}
    </div>
  );
}

function ResultCard({ r, attempts }: { r: FoundationResult; attempts: FoundationResult[] }) {
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{t.yourResult}</h2>
        <div className="flex items-center gap-2">
          <VerdictBadge r={r} />
          <span className="text-2xl font-semibold text-brand-700 tabular-nums">{pct(r.total)}</span>
        </div>
      </div>
      {r.finishReason === 'VIOLATION' && <p className="rounded-xl bg-alert-50 p-3 text-sm text-alert-600">{`${uz.exam.violationEnded}. ${uz.exam.askReopen}`}</p>}
      <SectionBars r={r} />
      {r.verdict !== 'FAILED' && (
        <div className="rounded-xl bg-brand-50 p-3">
          <div className="text-xs font-medium text-brand-800">{t.recommended}</div>
          <div className="text-lg font-semibold text-brand-800">{tracksText(r)}</div>
          <p className="mt-1 text-sm text-brand-800">{r.verdict === 'PASSED' ? t.passedNote : t.conditionalNote}</p>
        </div>
      )}
      {r.verdict === 'FAILED' && <p className="text-sm text-ink-muted">{t.failedNote}</p>}
      {attempts.length > 1 && (
        <p className="text-xs text-sand-500">{attempts.map((a) => `${t.attemptN(a.number)}: ${pct(a.total)}`).join(' · ')}</p>
      )}
    </Card>
  );
}
