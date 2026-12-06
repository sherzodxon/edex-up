import { Router } from 'express';
import { param } from '../../lib/http';
import { groupPlan } from '../../services/plan/core';

/** /groups/:gid/plan — staff: butun reja sanalari bilan; o'quvchi: faqat o'tilgan va bugungi darslar. */
export const planRouter = Router({ mergeParams: true });

planRouter.get('/', async (req, res) => {
  res.json(await groupPlan(param(req, 'gid'), { onlyPassed: req.groupAccess !== 'staff' }));
});
