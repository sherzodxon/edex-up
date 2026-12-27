import { readFile, rm } from 'node:fs/promises';
import type { Request, Response } from 'express';
import { parsePlanMarkdown, planImportSchema, uz } from '@edex/shared';
import { HttpError } from '../../lib/http';
import { MB, receiveFile } from '../../lib/upload';
import { buildPlanTemplate, readPlanWorkbook } from './excel';

/** Yuklangan reja fayli (.md / .xlsx) → darslar ro'yxati (hech narsa saqlanmaydi). Kurs va guruh rejasi uchun umumiy. */
export async function parsePlanFile(req: Request, res: Response) {
  const file = await receiveFile(req, res, 2 * MB);
  try {
    const name = file.originalname.toLowerCase();
    const buf = await readFile(file.path);
    const lessons = /\.(md|markdown|txt)$/.test(name)
      ? parsePlanMarkdown(buf.toString('utf8'))
      : name.endsWith('.xlsx')
        ? await readPlanWorkbook(buf).catch((e: Error) => {
            throw new HttpError(400, e.message);
          })
        : (() => {
            throw new HttpError(400, uz.plan.importBadFile);
          })();
    if (!lessons.length) throw new HttpError(400, uz.plan.importEmpty);
    return planImportSchema.parse(lessons);
  } finally {
    await rm(file.path, { force: true });
  }
}

export async function sendPlanTemplate(res: Response) {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="kurs-rejasi-shablon.xlsx"');
  res.send(await buildPlanTemplate());
}
