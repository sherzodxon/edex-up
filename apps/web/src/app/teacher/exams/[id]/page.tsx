'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { formatMonth, uz, type ExamDetail } from '@edex/shared';
import { api } from '@/lib/api';
import { ExamSteps, LockedNote, ProjectTab, QuestionsTab, SettingsTab } from '@/components/exam/editor-tabs';
import { ResultsView } from '@/components/exam/results';
import { ExamStatusBadge } from '@/components/exam/status';
import { BackLink, cx, ErrorText, PageHeader, Skeleton } from '@/components/ui';

const t = uz.exam;
type Tab = 'settings' | 'questions' | 'project' | 'results';

export default function TeacherExamPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const key = ['/teacher/exams', id];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<ExamDetail>(`/teacher/exams/${id}`) });
  const [tab, setTab] = useState<Tab>('settings');

  if (q.isLoading) return <Skeleton kind="detail" />;
  if (!q.data) return <ErrorText>{q.error?.message}</ErrorText>;
  const exam = q.data;
  const onChange = (d: ExamDetail) => {
    qc.setQueryData(key, d);
    qc.invalidateQueries({ queryKey: ['/teacher/exams'], exact: false, refetchType: 'none' });
  };
  const tabs: [Tab, string][] = [
    ['settings', t.settings],
    ...(exam.kind === 'TEST' || exam.kind === 'MIXED' ? [['questions', t.questions] as [Tab, string]] : []),
    ...(exam.kind === 'PROJECT' || exam.kind === 'MIXED' ? [['project', t.project] as [Tab, string]] : []),
    ['results', t.results],
  ];
  const active = tabs.some(([k]) => k === tab) ? tab : 'settings';

  return (
    <>
      <BackLink href="/teacher/exams" label={t.titles} />
      <PageHeader title={`${exam.group.name} · ${formatMonth(exam.month)}`} actions={<ExamStatusBadge status={exam.status} />} />
      <ExamSteps exam={exam} onOpen={setTab} />
      <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-sand-100 p-1">
        {tabs.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={active === k}
            onClick={() => setTab(k)}
            className={cx(
              'min-h-9 flex-1 rounded-lg px-4 text-sm font-medium whitespace-nowrap transition-colors',
              active === k ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {active !== 'results' && <LockedNote exam={exam} />}
      {/* key: holat o'zgarsa forma yangidan o'qiydi */}
      {active === 'settings' && <SettingsTab key={exam.status + exam.kind} exam={exam} onChange={onChange} />}
      {active === 'questions' && <QuestionsTab exam={exam} onChange={onChange} />}
      {active === 'project' && <ProjectTab key={exam.status} exam={exam} onChange={onChange} />}
      {active === 'results' && <ResultsView examId={exam.id} />}
    </>
  );
}
