'use client';

import { CircleCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { uz, type ExamDetail, type ExamQuestionRow } from '@edex/shared';
import { emptyContent, isEmpty, parseContent, type RichContent } from '@edex/shared/exam';
import { api } from '@/lib/api';
import { FileButton } from '../lms/file-button';
import { Button, cx, ErrorText, Modal, Toggle } from '../ui';
import { RichEditor } from './rich';

const t = uz.exam;

type EditableQuestion = {
  content: unknown;
  options: { content: unknown; isCorrect?: boolean }[];
  imageFileId?: string | null;
  imagePath: string | null;
};
export type QuestionBody = { content: RichContent; options: { content: RichContent; isCorrect: boolean }[]; imageFileId: string | null; saveToBank: boolean };

/** Oylik imtihon savoli */
export function QuestionForm({
  examId,
  question,
  onSaved,
  onClose,
}: {
  examId: string;
  question: ExamQuestionRow | null;
  onSaved: (d: ExamDetail) => void;
  onClose: () => void;
}) {
  const base = `/teacher/exams/${examId}/questions`;
  return (
    <QuestionEditor
      question={question}
      imageEndpoint={`/teacher/exams/${examId}/question-image`}
      bankToggle
      onClose={onClose}
      onSubmit={async (body) => onSaved(question ? await api.put<ExamDetail>(`${base}/${question.id}`, body) : await api.post<ExamDetail>(base, body))}
    />
  );
}

/** Savol qo'shish/tahrirlash: matn + 4 variant (bittasi to'g'ri) + rasm. `top` — qo'shimcha maydon (masalan bo'lim). */
export function QuestionEditor({
  question,
  imageEndpoint,
  bankToggle,
  top,
  onSubmit,
  onClose,
}: {
  question: EditableQuestion | null;
  imageEndpoint: string;
  bankToggle?: boolean;
  top?: React.ReactNode;
  onSubmit: (body: QuestionBody) => Promise<void>;
  onClose: () => void;
}) {
  const [content, setContent] = useState<RichContent>(parseContent(question?.content) ?? emptyContent());
  const [options, setOptions] = useState<RichContent[]>(
    question ? question.options.map((o) => parseContent(o.content) ?? emptyContent()) : [0, 1, 2, 3].map(() => emptyContent()),
  );
  const [correct, setCorrect] = useState(question ? Math.max(0, question.options.findIndex((o) => o.isCorrect)) : -1);
  const [image, setImage] = useState<{ fileId: string; path: string } | null>(
    question?.imageFileId && question.imagePath ? { fileId: question.imageFileId, path: question.imagePath } : null,
  );
  const [saveToBank, setSaveToBank] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function save() {
    if (isEmpty(content)) return setError(t.needQuestion);
    if (options.some(isEmpty)) return setError(t.needOptions);
    if (correct < 0) return setError(t.pickCorrect);
    setBusy(true);
    setError(undefined);
    const body = { content, options: options.map((c, i) => ({ content: c, isCorrect: i === correct })), imageFileId: image?.fileId ?? null, saveToBank };
    try {
      await onSubmit(body);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal wide title={question ? t.editQuestion : t.addQuestion} onClose={onClose}>
      <div className="space-y-4">
        {top}
        <div className="space-y-1">
          <span className="text-sm font-medium text-ink-soft">{t.questionText}</span>
          <RichEditor value={content} onChange={setContent} placeholder={t.questionText} />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {image ? (
            <>
              <img src={`/api${image.path}`} alt="" className="max-h-40 rounded-xl ring-1 ring-sand-200" />
              <Button size="sm" variant="ghost" onClick={() => setImage(null)}>
                <Trash2 className="size-4" aria-hidden />
                {t.removeFile}
              </Button>
            </>
          ) : (
            <FileButton
              label={t.image}
              accept="image/png,image/jpeg"
              maxBytes={5 * 1024 * 1024}
              endpoint={imageEndpoint}
              onDone={(r) => setImage(r as { fileId: string; path: string })}
            />
          )}
        </div>

        <div className="space-y-2">
          {options.map((c, i) => (
            <div key={i} className={cx('rounded-2xl p-3 ring-1 transition-colors', correct === i ? 'bg-brand-50 ring-brand-500' : 'bg-sand-50 ring-sand-200')}>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium">{t.option(i)}</span>
                <button
                  type="button"
                  role="radio"
                  aria-checked={correct === i}
                  onClick={() => setCorrect(i)}
                  className={cx(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                    correct === i ? 'bg-brand-600 text-white' : 'bg-white text-ink-muted ring-1 ring-sand-200 hover:text-brand-700',
                  )}
                >
                  <CircleCheck className="size-4" aria-hidden />
                  {t.correct}
                </button>
              </div>
              <RichEditor compact value={c} onChange={(v) => setOptions((o) => o.map((x, j) => (j === i ? v : x)))} placeholder={t.option(i)} />
            </div>
          ))}
        </div>

        {bankToggle && !question && <Toggle checked={saveToBank} onChange={setSaveToBank} label={t.saveToBank} />}
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {uz.common.cancel}
          </Button>
          <Button disabled={busy} onClick={save}>
            {busy ? uz.common.loading : uz.common.save}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
