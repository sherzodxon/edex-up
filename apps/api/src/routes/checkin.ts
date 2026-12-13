import { Router } from 'express';
import { checkInSchema } from '@edex/shared';
import { checkIn, myCheckIns } from '../services/checkin';

/** /checkin — ustoz va o'quvchi «keldim/ketdim» (mobil ilovadan, lokatsiya bilan). */
export const checkinRouter = Router();

checkinRouter.get('/', async (req, res) => {
  res.json(await myCheckIns(req.auth!.userId));
});

checkinRouter.post('/', async (req, res) => {
  const d = checkInSchema.parse(req.body);
  res.status(201).json(await checkIn({ id: req.auth!.userId, role: req.auth!.role }, d));
});
