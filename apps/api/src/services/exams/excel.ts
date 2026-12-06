// Savollarni Excel orqali import/eksport (EdexTest'dan soddalashtirilgan). Katakdagi $...$ — formula.
// Import ikki bosqich: preview hech narsa saqlamaydi; commit — tanlangan qatorlar QAYTA tekshiriladi.
import ExcelJS from 'exceljs';
import { uz } from '@edex/shared';
import { fromText, plainText, readQuestion, type RichContent } from '@edex/shared/exam';

export const MAX_IMPORT_ROWS = 500;
const HEADERS = uz.exam.excelHeaders;

export function cellText(v: ExcelJS.CellValue | undefined): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((r) => r.text).join('');
    if ('text' in v) return String(v.text);
    if ('result' in v) return String(v.result ?? '');
  }
  return String(v);
}

export type PreviewRow =
  | { row: number; ok: true; question: { content: RichContent; options: { content: RichContent; isCorrect: boolean }[] }; warnings: string[] }
  | { row: number; ok: false; error: string };

/** Qatorlarni o'qiydi: A — savol, B — to'g'ri javob, C–E — boshqa variantlar. */
export async function previewWorkbook(buffer: Buffer): Promise<PreviewRow[]> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new Error(uz.exam.excelBadFile);
  }
  const ws = wb.worksheets[0];
  if (!ws) throw new Error(uz.exam.excelEmpty);
  const rows: PreviewRow[] = [];
  ws.eachRow((r, n) => {
    if (n === 1) return; // sarlavha
    const cells = [1, 2, 3, 4, 5].map((c) => cellText(r.getCell(c).value).trim());
    if (cells.every((c) => !c)) return;
    if (rows.length >= MAX_IMPORT_ROWS) return;
    const content = fromText(cells[0]);
    const options = cells.slice(1).map((t, i) => ({ content: fromText(t), isCorrect: i === 0 }));
    const read = readQuestion(content, options);
    rows.push('error' in read ? { row: n, ok: false, error: read.error.message } : { row: n, ok: true, question: { content: read.question.content, options: read.question.options }, warnings: read.warnings });
  });
  if (!rows.length) throw new Error(uz.exam.excelEmpty);
  return rows;
}

/** Shablon va eksport bir xil ko'rinishda (shablon bitta namuna qator bilan). */
export async function buildWorkbook(questions: { content: unknown; text: string; options: { content: unknown; text: string; isCorrect: boolean }[] }[]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Savollar');
  ws.addRow([...HEADERS]);
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE1F6CC' } };
  ws.columns = HEADERS.map((_, i) => ({ width: i === 0 ? 60 : 28 }));
  const list = questions.length
    ? questions
    : [
        {
          content: fromText('$2^{3}$ nechaga teng?'),
          text: '',
          options: ['8', '6', '9', '5'].map((t, i) => ({ content: fromText(t), text: t, isCorrect: i === 0 })),
        },
      ];
  for (const q of list) {
    const correct = q.options.find((o) => o.isCorrect);
    const others = q.options.filter((o) => !o.isCorrect);
    const txt = (c: unknown, fallback: string) => plainText(c as RichContent) || fallback;
    ws.addRow([txt(q.content, q.text), ...(correct ? [txt(correct.content, correct.text)] : ['']), ...others.map((o) => txt(o.content, o.text))]);
  }
  const help = wb.addWorksheet("Yo'riqnoma");
  [
    "A ustun — savol, B — to'g'ri javob, C–E — qolgan 3 variant.",
    'Formula: $...$ ichida LaTeX, masalan $\\frac{1}{2}$ yoki $x^{2}$.',
    'Oddiy dollar belgisi: \\$',
    "Har bir qatorda aniq 4 ta variant bo'lishi kerak.",
    `Bir faylda ko'pi bilan ${MAX_IMPORT_ROWS} ta savol.`,
  ].forEach((t) => help.addRow([t]));
  help.getColumn(1).width = 90;
  return Buffer.from(await wb.xlsx.writeBuffer());
}
