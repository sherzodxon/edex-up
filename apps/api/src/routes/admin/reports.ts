import { Router } from 'express';
import { currentMonth, monthQuerySchema } from '@edex/shared';
import { monthReport } from '../../services/reports';
import { reportWorkbook } from '../../services/reports-excel';

/** Oylik hisobotlar: kurs daromadi, chegirmalar, to'ldirilganlik, ustozlar. */
export const reportsRouter = Router();

const monthOfQuery = (query: unknown) => monthQuerySchema.parse(query).month ?? currentMonth();

reportsRouter.get('/', async (req, res) => {
  res.json(await monthReport(monthOfQuery(req.query)));
});

reportsRouter.get('/export', async (req, res) => {
  const month = monthOfQuery(req.query);
  const file = await reportWorkbook(await monthReport(month));
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="hisobot-${month}.xlsx"`);
  res.send(file);
});
