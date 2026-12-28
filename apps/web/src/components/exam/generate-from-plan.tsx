'use client';

import { useQuery } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { formatDateOnly, uz, type ExamDetail, type ExamGenerateResult, type ExamPlanTopic } from '@edex/shared';
import { api } from '@/lib/api';
import { AiQuotaNote } from '../ai-quota';
import { AiLoader } from '../ai-motion';
import { Badge, Button, cx, DotsLoader, EmptyState, ErrorText, Field, Input, Modal, SelectRow, Skeleton } from '../ui';

const t = uz.exam;

/** O'tilgan mavzulardan test tuzish: standart — imtihon oyida o'tilgan mavzular tanlangan. */
export function GenerateFromPlan({ exam, onClose, onDone }: { exam: ExamDetail; onClose: () => void; onDone: (d: ExamDetail, note: string) => void }) {
  const q = useQuery({ queryKey: ['/teacher/exams', exam.id, 'plan-topics'], queryFn: () => api.get<ExamPlanTopic[]>(`/teacher/exams/${exam.id}/plan-topics`) });
  const [mode, setMode] = useState<'TERMS' | 'AI'>('TERMS');
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const room = exam.limit.max === null ? 30 : Math.max(0, exam.limit.max - exam.questions.length);
  const [max, setMax] = useState(String(Math.min(room, 30) || 1));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  // unitlarda konspekt yo'q — AI usulida ko'rinmaydi
  const topics = (q.data ?? []).filter((x) => mode === 'TERMS' || x.kind !== 'unit');
  const sel = new Set(topics.filter((x) => (picked ? picked.has(x.id) : x.inMonth)).map((x) => x.id));
  const toggle = (id: string) => {
    const n = new Set(sel);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setPicked(n);
  };

  async function run() {
    setBusy(true);
    setError(undefined);
    try {
      const r = await api.post<ExamGenerateResult>(`/teacher/exams/${exam.id}/questions/generate`, { mode, topicIds: [...sel], max: Number(max) });
      onDone(r.exam, [t.genDone(r.added), r.skippedTopics.length ? (mode === 'AI' ? t.genAiSkipped : t.genSkipped)(r.skippedTopics.join(', ')) : '', mode === 'AI' ? t.genAiCheck : ''].filter(Boolean).join('. '));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={t.genTitle} onClose={onClose}>
      <div className="space-y-4">
        <div role="radiogroup" aria-label={t.genMode} className="grid gap-2 sm:grid-cols-2">
          {(['TERMS', 'AI'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              disabled={busy || (m === 'AI' && !exam.aiEnabled)}
              onClick={() => setMode(m)}
              className={cx(
                'rounded-xl px-3 py-3 text-left text-sm ring-1 transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                mode === m ? 'bg-brand-50 ring-brand-500' : 'bg-white ring-sand-200 hover:bg-sand-50',
              )}
            >
              <span className={cx('block font-medium', mode === m && 'text-brand-700')}>{m === 'AI' ? t.genModeAi : t.genModeTerms}</span>
              <span className="text-xs text-ink-muted">{m === 'TERMS' ? t.genModeTermsHint : exam.aiEnabled ? t.genModeAiHint : t.genAiOff}</span>
            </button>
          ))}
        </div>
        {q.isLoading && <Skeleton kind="rows" />}
        <ErrorText>{q.error?.message}</ErrorText>
        {q.data && !topics.length && <EmptyState text={t.genNone} />}
        {topics.length > 0 && (
          <div className="max-h-80 space-y-1.5 overflow-y-auto p-px pr-1">
            {topics.map((x) => (
              <SelectRow
                key={x.id}
                selected={sel.has(x.id)}
                onToggle={() => toggle(x.id)}
                right={
                  <span className="flex shrink-0 items-center gap-2 text-xs text-ink-muted">
                    {x.inMonth && <Badge tone="brand">{t.genMonth}</Badge>}
                    {mode === 'AI' && !x.hasContent ? (
                      <span className="text-alert-600">{t.genNoContent}</span>
                    ) : (
                      <span className={mode === 'TERMS' && x.terms < 1 ? 'text-alert-600' : undefined}>{(x.kind === 'unit' ? t.unitWords : t.genTerms)(x.terms)}</span>
                    )}
                    {x.dates[0] && <span className="hidden font-mono sm:inline">{formatDateOnly(x.dates[0])}</span>}
                  </span>
                }
              >
                {x.title}
              </SelectRow>
            ))}
          </div>
        )}
        <Field label={t.genMax}>
          <Input type="number" min={1} max={mode === 'AI' ? 30 : 200} value={max} onChange={(e) => setMax(e.target.value)} className="w-32" />
        </Field>
        <ErrorText>{error}</ErrorText>
        {mode === 'AI' && !busy && <AiQuotaNote watch={error} />}
        {busy && mode === 'AI' && <AiLoader label={t.genAiThinking} />}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {uz.common.cancel}
          </Button>
          <Button onClick={run} disabled={busy || !sel.size || !(Number(max) > 0)}>
            {busy ? <DotsLoader className="size-4" /> : <Sparkles className="size-4" aria-hidden />}
            {t.genRun}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
