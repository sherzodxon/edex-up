'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, BookOpen, ClipboardCheck, FileCheck, Lightbulb, ListChecks, Sparkles, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { currentMonth, toQuery, uz } from '@edex/shared';
import { api } from '@/lib/api';
import { StatCard } from '@/components/stat-card';
import { ErrorText, Input, PageHeader, Skeleton } from '@/components/ui';

const t = uz.exam;
type Sum = { calls: number; inputTokens: number; outputTokens: number; costUsd: number };
type Costs = { month: string; total: Sum; exams: Sum; homework: Sum; advice: Sum; questions?: Sum; enrich?: Sum; byExam: (Sum & { examId: string; group: string })[]; aiEnabled: boolean };

const num = (n: number) => n.toLocaleString('uz-UZ');
const usd = (n: number) => (n > 0 && n < 0.01 ? '<$0.01' : `$${n.toFixed(2)}`);

function Tile({ icon, label, s, total }: { icon: LucideIcon; label: string; s: Sum; total?: number }) {
  const share = total === undefined ? undefined : total ? s.costUsd / total : 0;
  return (
    <StatCard
      hero={total === undefined}
      icon={icon}
      label={label}
      value={usd(s.costUsd)}
      share={share}
      hint={
        <>
          {share !== undefined && <span className="block font-medium">{uz.stat.ofTotal(Math.round(share * 100))}</span>}
          {`${t.aiCalls}: ${s.calls} · ${t.tokensIn}: ${num(s.inputTokens)} · ${t.tokensOut}: ${num(s.outputTokens)}`}
        </>
      }
    />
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
      {q.isLoading && <Skeleton kind="stats" />}
      {q.data && (
        <div className="space-y-4">
          {!q.data.aiEnabled && (
            <p className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
              <AlertTriangle className="size-4 shrink-0" aria-hidden />
              {t.aiDisabled}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Tile icon={Sparkles} label={t.total} s={q.data.total} />
            <Tile icon={ClipboardCheck} label={t.byExam} s={q.data.exams} total={q.data.total.costUsd} />
            <Tile icon={FileCheck} label={t.byHomework} s={q.data.homework} total={q.data.total.costUsd} />
            <Tile icon={Lightbulb} label={t.byAdvice} s={q.data.advice} total={q.data.total.costUsd} />
            {q.data.questions && <Tile icon={ListChecks} label={t.byQuestions} s={q.data.questions} total={q.data.total.costUsd} />}
            {q.data.enrich && <Tile icon={BookOpen} label={t.byEnrich} s={q.data.enrich} total={q.data.total.costUsd} />}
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
