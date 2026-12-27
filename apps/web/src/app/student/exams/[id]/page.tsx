'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { formatDateTimeTashkent, pollUntil, uz, type StudentExamView } from '@edex/shared';
import { api } from '@/lib/api';
import { ProjectPart, Solver, TestOutcome } from '@/components/exam/solve';
import { ExamStatusBadge, pct } from '@/components/exam/status';
import { BackLink, Button, Card, EmptyState, ErrorText, PageHeader, Skeleton } from '@/components/ui';

const t = uz.exam;

function ResultCard({ view }: { view: StudentExamView }) {
  const r = view.result;
  if (!r) return view.status === 'GRADING' || view.attempt?.finished ? <p className="text-sm text-sand-500">{t.resultPending}</p> : null;
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{t.yourScore}</h2>
        <span className="text-2xl font-semibold text-brand-700">{pct(r.finalPercent)}</span>
      </div>
      {view.kind === 'MIXED' && (
        <div className="flex gap-4 text-sm text-ink-muted">
          <span>{`${t.testPart}: ${pct(r.testPercent)}`}</span>
          <span>{`${t.projectPart}: ${pct(r.projectPercent)}`}</span>
        </div>
      )}
      {r.criteria.length > 0 && (
        <ul className="divide-y divide-sand-100 text-sm">
          {r.criteria.map((c) => (
            <li key={c.name} className="py-2">
              <div className="flex justify-between gap-2">
                <span className="font-medium">{c.name}</span>
                <span>{`${c.score ?? uz.common.none} / ${c.maxPoints}`}</span>
              </div>
              {c.comment && <p className="text-xs text-ink-muted">{c.comment}</p>}
            </li>
          ))}
        </ul>
      )}
      {r.teacherComment && <p className="rounded-xl bg-sand-50 p-3 text-sm">{r.teacherComment}</p>}
    </Card>
  );
}

export default function StudentExamPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const key = ['/student/exams', id];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api.get<StudentExamView>(`/student/exams/${id}`),
    // qoidabuzarlik bilan yopilgan: ustoz qayta ochsa, sahifa o'zi davom etadi
    refetchInterval: (x) => {
      const d = x.state.data;
      if (d?.attempt?.finished && d.attempt.finishReason === 'VIOLATION') return 10_000;
      // boshlanishini kutyapti: vaqti kelganda sahifa o'zi ochiladi
      return d?.status === 'SCHEDULED' && !d.canAnswer ? pollUntil(d.startsAt, d.serverNow) : false;
    },
  });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  if (q.isLoading) return <Skeleton kind="detail" />;
  if (!q.data) return <ErrorText>{q.error?.message}</ErrorText>;
  const v = q.data;
  const set = (d: StudentExamView) => qc.setQueryData(key, d);
  const hasTest = v.kind === 'TEST' || v.kind === 'MIXED';
  const solving = hasTest && v.canAnswer && !!v.attempt && !v.attempt.finished;
  const canStart = hasTest && v.canAnswer && (!v.attempt || v.attempt.finished);
  const notOpen = v.status === 'SCHEDULED' && !v.canAnswer;

  async function start() {
    setBusy(true);
    setError(undefined);
    try {
      set(await api.post<StudentExamView>(`/student/exams/${id}/start`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {!solving && <BackLink href="/student/exams" label={t.titles} />}
      <PageHeader title={v.title || `${t.title} · ${v.group.name}`} actions={<ExamStatusBadge status={v.status} />} />
      <ErrorText>{error}</ErrorText>
      <div className="space-y-4">
        {notOpen && (
          <EmptyState icon={CalendarClock} text={v.startsAt ? `${t.notOpenYet}: ${formatDateTimeTashkent(v.startsAt)}` : t.notOpenYet} />
        )}
        {canStart && (
          <Card className="space-y-3 text-center">
            <p className="text-sm text-ink-muted">{v.deadline && `${t.endsAt}: ${formatDateTimeTashkent(v.deadline)}`}</p>
            <p className="text-sm font-medium text-alert-600">{t.leaveWarning(3)}</p>
            <Button disabled={busy} onClick={start}>
              {v.attempt ? t.continue : t.start}
            </Button>
          </Card>
        )}
        {solving && <Solver view={v} base={`/student/exams/${v.id}`} storeKey={`exam:${v.id}`} onUpdate={set} />}
        {!solving && <TestOutcome view={v} />}
        {!solving && <ProjectPart view={v} onUpdate={set} />}
        {!solving && <ResultCard view={v} />}
      </div>
    </>
  );
}
