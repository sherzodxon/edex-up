'use client';

import { useQuery } from '@tanstack/react-query';
import { Eye } from 'lucide-react';
import { useParams } from 'next/navigation';
import { formatDateTimeTashkent, formatMonth, uz, type ExamResults } from '@edex/shared';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { QuestionsTab } from '@/components/exam/editor-tabs';
import { ResultsView } from '@/components/exam/results';
import { ExamStatusBadge } from '@/components/exam/status';
import { BackLink, Card, InfoRow, PageHeader } from '@/components/ui';

const t = uz.exam;

export default function AdminExamPage() {
  const { id } = useParams<{ id: string }>();
  const url = `/admin/exams/${id}/results`;
  const q = useQuery({ queryKey: [url], queryFn: () => api.get<ExamResults>(url) });
  const e = q.data?.exam;

  return (
    <>
      <BackLink href="/admin/exams" label={t.control} />
      <PageHeader title={e ? `${e.group.name} · ${formatMonth(e.month)}` : t.title} actions={e && <ExamStatusBadge status={e.status} />} />
      <p className="mb-4 flex items-center gap-2 rounded-xl bg-sand-100 p-3 text-sm text-ink-muted">
        <Eye className="size-4 shrink-0" aria-hidden />
        {t.adminReadOnly}
      </p>
      {e && (
        <Card className="mb-4">
          <InfoRow label={t.teacher} value={fullName(e.group.teacher)} />
          <InfoRow label={t.type} value={t.kind[e.kind]} />
          <InfoRow label={t.startsAt} value={e.startsAt && formatDateTimeTashkent(e.startsAt)} />
          <InfoRow label={t.endsAt} value={e.endsAt && formatDateTimeTashkent(e.endsAt)} />
          {(e.kind === 'TEST' || e.kind === 'MIXED') && <InfoRow label={t.questions} value={e.questions.length} />}
          {e.kind === 'MIXED' && <InfoRow label={t.testWeight} value={`${e.testWeight}%`} />}
        </Card>
      )}
      {e && (e.kind === 'TEST' || e.kind === 'MIXED') && e.questions.length > 0 && (
        <details className="mb-4 rounded-(--radius-card) bg-white p-4 ring-1 ring-sand-200">
          <summary className="cursor-pointer text-lg">{`${t.structure} (${e.questions.length})`}</summary>
          <div className="mt-4">
            {/* admin faqat ko'radi */}
            <QuestionsTab exam={{ ...e, editable: false }} onChange={() => {}} />
          </div>
        </details>
      )}
      <ResultsView examId={id} admin />
    </>
  );
}
