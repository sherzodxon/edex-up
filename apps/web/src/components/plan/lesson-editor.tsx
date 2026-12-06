'use client';

import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { ApiError, uz, type PlanLessonRow } from '@edex/shared';
import { Button, cx, ErrorText, Field, Input, Textarea } from '../ui';
import { Markdown } from './markdown';

const t = uz.plan;
type Draft = Pick<PlanLessonRow, 'title' | 'content' | 'terms'>;

/** Dars muharriri (kurs rejasi va ustozning qo'shimcha darsi): mavzu, Markdown konspekt jonli ko'rinish bilan, terminlar. `head` — mavzu yonidagi maydon. */
export function LessonEditor<D extends Draft>({
  initial,
  onSave,
  onCancel,
  head,
}: {
  initial: D;
  onSave: (d: D) => Promise<unknown>;
  onCancel: () => void;
  head?: (d: D, set: (d: D) => void) => React.ReactNode;
}) {
  const [d, setD] = useState(initial);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const setTerm = (i: number, patch: Partial<PlanLessonRow['terms'][number]>) => setD({ ...d, terms: d.terms.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  async function save() {
    setBusy(true);
    setError(undefined);
    try {
      await onSave({ ...d, terms: d.terms.filter((x) => x.term.trim()) });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : uz.errors.unknown);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      <div className={cx('grid gap-3', head && 'sm:grid-cols-[1fr_minmax(7rem,auto)]')}>
        <Field label={t.lessonTitle} invalid={!d.title.trim() && !!error}>
          <Input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} className="text-base font-semibold" />
        </Field>
        {head?.(d, setD)}
      </div>
      <Field label={t.content} hint={t.contentHint}>
        <span className="grid gap-3 lg:grid-cols-2">
          <Textarea rows={18} value={d.content} onChange={(e) => setD({ ...d, content: e.target.value })} className="font-mono text-[13px] leading-relaxed" />
          <span className="scrollbar-thin block max-h-[29rem] overflow-y-auto rounded-xl bg-white p-4 ring-1 ring-sand-200">
            <span className="mb-2 block text-xs font-semibold text-ink-muted uppercase">{t.preview}</span>
            <Markdown text={d.content} />
          </span>
        </span>
      </Field>
      <div className="space-y-2">
        <div className="text-sm font-medium text-ink-soft">{t.terms}</div>
        {d.terms.map((x, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,12rem)_1fr_auto] gap-2">
            <Input aria-label={t.term} placeholder={t.term} value={x.term} onChange={(e) => setTerm(i, { term: e.target.value })} className="font-mono" />
            <Input aria-label={t.definition} placeholder={t.definition} value={x.definition} onChange={(e) => setTerm(i, { definition: e.target.value })} />
            <Button variant="ghost" aria-label={t.removeTerm} className="px-3" onClick={() => setD({ ...d, terms: d.terms.filter((_, j) => j !== i) })}>
              <X className="size-4" aria-hidden />
            </Button>
          </div>
        ))}
        <Button size="sm" variant="secondary" onClick={() => setD({ ...d, terms: [...d.terms, { term: '', definition: '' }] })}>
          <Plus className="size-3.5" aria-hidden />
          {t.addTerm}
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {uz.common.cancel}
        </Button>
        <Button onClick={save} disabled={busy}>
          {busy ? uz.common.loading : uz.common.save}
        </Button>
      </div>
    </div>
  );
}
