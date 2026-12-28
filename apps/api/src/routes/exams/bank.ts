import { Router, type Request } from 'express';
import { prisma, type Prisma } from '@edex/db';
import { listQuerySchema, uz } from '@edex/shared';
import { readQuestion } from '@edex/shared/exam';
import { z } from 'zod';
import { HttpError } from '../../lib/http';
import { imagePath } from '../../services/exams/core';
import { buildWorkbook } from '../../services/exams/excel';

/** /teacher/bank — ustozning savollar banki. */
export const bankRouter = Router();
const tid = (req: Request) => req.auth!.userId;

function toBank(body: unknown) {
  const d = z.object({ content: z.unknown(), options: z.array(z.unknown()), imageFileId: z.string().nullish(), courseId: z.string().nullish() }).parse(body);
  const read = readQuestion(d.content, d.options);
  if ('error' in read) throw new HttpError(400, read.error.message);
  return {
    content: read.question.content as Prisma.InputJsonValue,
    text: read.question.text,
    options: read.question.options as unknown as Prisma.InputJsonValue,
    imageFileId: d.imageFileId ?? null,
    courseId: d.courseId ?? null,
  };
}

bankRouter.get('/', async (req, res) => {
  const { q, page, pageSize } = listQuerySchema.parse(req.query);
  const where: Prisma.BankQuestionWhereInput = { teacherId: tid(req), ...(q && { text: { contains: q, mode: 'insensitive' } }) };
  const [items, total] = await Promise.all([
    prisma.bankQuestion.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
    prisma.bankQuestion.count({ where }),
  ]);
  res.json({ items: items.map(({ imageFileId, ...b }) => ({ ...b, imagePath: imagePath(imageFileId, tid(req)) })), total, page, pageSize });
});

bankRouter.post('/', async (req, res) => {
  res.status(201).json(await prisma.bankQuestion.create({ data: { ...toBank(req.body), teacherId: tid(req) } }));
});

/** Excel commit bankka: har savol qayta tekshiriladi. */
bankRouter.post('/import', async (req, res) => {
  const { questions } = z.object({ questions: z.array(z.unknown()).min(1).max(500) }).parse(req.body);
  const rows = questions.map(toBank);
  await prisma.bankQuestion.createMany({ data: rows.map((r) => ({ ...r, teacherId: tid(req) })) });
  res.status(201).json({ created: rows.length });
});

bankRouter.delete('/:id', async (req, res) => {
  const r = await prisma.bankQuestion.deleteMany({ where: { id: String(req.params.id), teacherId: tid(req) } });
  if (!r.count) throw new HttpError(404, uz.errors.notFound);
  res.status(204).end();
});

const xlsx = { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };

bankRouter.get('/excel/template', async (_req, res) => {
  res.set({ ...xlsx, 'Content-Disposition': 'attachment; filename="savollar-shablon.xlsx"' });
  res.send(await buildWorkbook([]));
});

bankRouter.get('/excel/export', async (req, res) => {
  const rows = await prisma.bankQuestion.findMany({ where: { teacherId: tid(req) }, orderBy: { createdAt: 'asc' } });
  res.set({ ...xlsx, 'Content-Disposition': 'attachment; filename="savollar-banki.xlsx"' });
  res.send(await buildWorkbook(rows.map((r) => ({ content: r.content, text: r.text, options: r.options as { content: unknown; text: string; isCorrect: boolean }[] }))));
});
