import { Router } from 'express';
import { prisma } from '@edex/db';
import { currentMonth, monthParamSchema, monthPlanSchema, monthQuerySchema } from '@edex/shared';
import { audit } from '../../lib/audit';
import { monthReport, planRows } from '../../services/reports';
import { reportWorkbook } from '../../services/reports-excel';

/** Oylik hisobotlar: kurs daromadi, chegirmalar, to'ldirilganlik, ustozlar. */
export const reportsRouter = Router();

const monthOfQuery = (query: unknown) => monthQuerySchema.parse(query).month ?? currentMonth();

reportsRouter.get('/', async (req, res) => {
  res.json(await monthReport(monthOfQuery(req.query)));
});

/** Tanlangan oy va undan oldingi 5 oy: reja va fakt (yangisidan eskisiga) */
reportsRouter.get('/plan', async (req, res) => {
  res.json(await planRows(monthOfQuery(req.query), 6));
});

reportsRouter.put('/plan/:month', async (req, res) => {
  const { month } = monthParamSchema.parse(req.params);
  const d = monthPlanSchema.parse(req.body);
  await prisma.$transaction(async (tx) => {
    await tx.monthPlan.upsert({ where: { month }, create: { month, ...d }, update: d });
    await audit(tx, req.auth!.userId, 'monthPlan.set', 'MonthPlan', month, d);
  });
  res.json((await planRows(month, 1))[0]);
});

reportsRouter.get('/export', async (req, res) => {
  const month = monthOfQuery(req.query);
  const file = await reportWorkbook(await monthReport(month));
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="hisobot-${month}.xlsx"`);
  res.send(file);
});
