'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import { currentMonth, toQuery, uz } from '@edex/shared';
import { api } from '@/lib/api';
import { Card, ErrorText, Input, PageHeader, Spinner } from '@/components/ui';

const t = uz.exam;
type Sum = { calls: number; inputTokens: number; outputTokens: number; costUsd: number };
type Costs = { month: string; total: Sum; exams: Sum; homework: Sum; advice: Sum; questions?: Sum; enrich?: Sum; byExam: (Sum & { examId: string; group: string })[]; aiEnabled: boolean };

const num = (n: number) => n.toLocaleString('uz-UZ');
const usd = (n: number) => (n > 0 && n < 0.01 ? '<$0.01' : `$${n.toFixed(2)}`);

function Tile({ label, s }: { label: string; s: Sum }) {
  return (
    <Card className="space-y-1">
      <div className="text-sm text-ink-muted">{label}</div>
      <div className="font-mono text-2xl font-semibold tabular-nums">{usd(s.costUsd)}</div>
      <div className="text-xs text-sand-500">{`${t.aiCalls}: ${s.calls} · ${t.tokensIn}: ${num(s.inputTokens)} · ${t.tokensOut}: ${num(s.outputTokens)}`}</div>
    </Card>
  );
}

export default function AiCostsPage() {
  const [month, setMonth] = useState(currentMonth());
  const q = useQuery({ queryKey: ['/admin/exams/ai-costs', month], queryFn: () => api.get<Costs>(`/admin/exams/ai-costs${toQuery({ month })}`) });

  return (
    <>
      <PageHeader title={t.aiCosts} />
      <Input type="month" aria-label={t.month} className="mb-4 sm:max-w-44" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Spinner />}
      {q.data && (
        <div className="space-y-4">
          {!q.data.aiEnabled && (
            <p className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
              <AlertTriangle className="size-4 shrink-0" aria-hidden />
              {t.aiDisabled}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Tile label={t.total} s={q.data.total} />
            <Tile label={t.byExam} s={q.data.exams} />
            <Tile label={t.byHomework} s={q.data.homework} />
            <Tile label={t.byAdvice} s={q.data.advice} />
            {q.data.questions && <Tile label={t.byQuestions} s={q.data.questions} />}
            {q.data.enrich && <Tile label={t.byEnrich} s={q.data.enrich} />}
          </div>
          {q.data.byExam.length > 0 && (
            <div className="overflow-x-auto rounded-(--radius-card) bg-white ring-1 ring-sand-200">
              <table className="w-full sm:min-w-[560px] text-left text-sm">
                <thead className="border-b border-sand-200 bg-sand-50 text-xs text-sand-500 uppercase">
                  <tr>
                    <th className="px-4 py-3 font-medium">{t.group}</th>
                    <th className="px-4 py-3 text-right font-medium">{t.aiCalls}</th>
                    <th className="max-sm:hidden px-4 py-3 text-right font-medium">{t.tokensIn}</th>
                    <th className="max-sm:hidden px-4 py-3 text-right font-medium">{t.tokensOut}</th>
                    <th className="px-4 py-3 text-right font-medium">{t.costUsd}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand-100 tabular-nums">
                  {q.data.byExam.map((r) => (
                    <tr key={r.examId}>
                      <td className="px-4 py-3 font-medium">{r.group}</td>
                      <td className="px-4 py-3 text-right">{r.calls}</td>
                      <td className="max-sm:hidden px-4 py-3 text-right">{num(r.inputTokens)}</td>
                      <td className="max-sm:hidden px-4 py-3 text-right">{num(r.outputTokens)}</td>
                      <td className="px-4 py-3 text-right font-semibold">{usd(r.costUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </>
  );
}
