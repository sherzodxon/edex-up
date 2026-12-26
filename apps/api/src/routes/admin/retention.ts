import { Router } from 'express';
import { leftReportQuerySchema } from '@edex/shared';
import { leftReport, riskList } from '../../services/retention';

/** Ketish xavfi bor o'quvchilar va ketganlar hisoboti. Yozish amallari — `/admin/students/:id/leave|contacts`. */
export const retentionRouter = Router();

retentionRouter.get('/risk', async (req, res) => {
  res.json(await riskList(req.auth!.userId));
});

retentionRouter.get('/left', async (req, res) => {
  res.json(await leftReport(leftReportQuerySchema.parse(req.query).months));
});
