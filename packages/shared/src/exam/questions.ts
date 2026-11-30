// Savolni tekshirish (EdexTest'dan). `text` serverda content'dan hosil qilinadi — klient yuborgan matnga ishonilmaydi.
import { compareKey, contentIssues, isEmpty, parseContent, plainText, type ContentIssue, type RichContent } from './content';
import { checkLatex } from './katex';

export const OPTION_COUNT = 4;
const LETTER = 'ABCD';

export type OptionDraft = { text: string; content: RichContent; isCorrect: boolean };
export type QuestionDraft = { text: string; content: RichContent; options: OptionDraft[] };
export type ReadError = { code: string; message: string; details?: { where: string; issues: ContentIssue[] }[] };

export function readQuestion(rawContent: unknown, rawOptions: unknown): { error: ReadError } | { question: QuestionDraft; warnings: string[] } {
  const content = parseContent(rawContent);
  if (!content || isEmpty(content)) return { error: { code: 'TEXT_REQUIRED', message: 'Savol matnini kiriting' } };
  const list: unknown[] = Array.isArray(rawOptions) ? rawOptions : [];
  const options = list.flatMap((o) => {
    const opt = o as { content?: unknown; isCorrect?: unknown } | null;
    const c = parseContent(opt?.content);
    return c && !isEmpty(c) ? [{ content: c, isCorrect: opt?.isCorrect === true }] : [];
  });
  if (list.length !== OPTION_COUNT || options.length !== OPTION_COUNT) {
    return { error: { code: 'BAD_OPTIONS', message: `Aniq ${OPTION_COUNT} ta variant bo'lishi va hammasi to'ldirilishi kerak` } };
  }
  if (options.filter((o) => o.isCorrect).length !== 1) return { error: { code: 'ONE_CORRECT', message: "Bitta to'g'ri javobni belgilang" } };

  const details = [
    { where: 'Savol', issues: contentIssues(content, checkLatex) },
    ...options.map((o, i) => ({ where: `${LETTER[i]} variant`, issues: contentIssues(o.content, checkLatex) })),
  ].filter((d) => d.issues.length);
  const errors = details.filter((d) => d.issues.some((x) => x.level === 'error'));
  if (errors.length) {
    const first = errors[0];
    return { error: { code: 'BAD_CONTENT', message: `${first.where}: ${first.issues.find((x) => x.level === 'error')!.message}`, details } };
  }
  if (new Set(options.map((o) => compareKey(o.content))).size !== options.length) {
    return { error: { code: 'SAME_OPTIONS', message: 'Javoblar bir-biridan farq qilishi kerak' } };
  }
  const warnings = details.flatMap((d) => d.issues.filter((x) => x.level === 'warning').map((x) => `${d.where}: ${x.message}`));
  return {
    question: {
      content,
      text: plainText(content),
      options: options.map((o) => ({ content: o.content, text: plainText(o.content), isCorrect: o.isCorrect })),
    },
    warnings,
  };
}
