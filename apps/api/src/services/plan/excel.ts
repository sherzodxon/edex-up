// Kurs rejasi Excel'i: A — oy, B — mavzu, C — konspekt (Markdown), D — terminlar (har qatorda "atama — izoh").
import ExcelJS from 'exceljs';
import { parseTermLine, uz, type PlanLessonDraft } from '@edex/shared';
import { cellText } from '../exams/excel';

const t = uz.plan;

export async function readPlanWorkbook(buffer: Buffer): Promise<PlanLessonDraft[]> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new Error(t.importBadFile);
  }
  const ws = wb.worksheets[0];
  const out: PlanLessonDraft[] = [];
  let month = 1;
  ws?.eachRow((r, n) => {
    if (n === 1) return; // sarlavha
    const [m, title, content, terms] = [1, 2, 3, 4].map((c) => cellText(r.getCell(c).value).trim());
    if (!title) return;
    const num = Number(/\d+/.exec(m)?.[0]);
    if (num > 0) month = num;
    out.push({
      month,
      title,
      content,
      terms: terms
        .split(/\r?\n/)
        .map((l) => parseTermLine(/^\s*[-*+]\s/.test(l) ? l : `- ${l}`))
        .filter((x): x is NonNullable<typeof x> => !!x),
    });
  });
  return out;
}

export async function buildPlanTemplate() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(t.title);
  ws.columns = t.excelHeaders.map((h, i) => ({ header: h, width: [8, 32, 60, 45][i] }));
  ws.getRow(1).font = { bold: true };
  ws.addRow([1, "Python'ga kirish", "**Python** — dasturlash tili.\n\n- o'rnatish\n- birinchi dastur", "Interpreter — kodni qatorma-qator bajaradi\nIDE — dasturlash muhiti"]);
  ws.addRow([1, "O'zgaruvchilar", '```python\nx = 5\n```', "O'zgaruvchi — qiymat saqlaydigan nom"]);
  ws.addRow([2, 'Sikllar', 'for va while', 'Sikl — takrorlanuvchi amal']);
  for (const row of [2, 3, 4]) ws.getRow(row).alignment = { wrapText: true, vertical: 'top' };
  return Buffer.from(await wb.xlsx.writeBuffer());
}
