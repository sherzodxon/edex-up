import { Router, type RequestHandler } from 'express';
import { lessonMoveSchema, uz } from '@edex/shared';
import { HttpError, param } from '../../lib/http';
import { cancelMove, moveLesson, moveOptions, upcomingMoves } from '../../services/lesson-moves';

/** /groups/:gid/moves — bitta darsni ko'chirish. Ko'rish — guruhdagi hamma, o'zgartirish — admin va guruh ustozi. */
export const movesRouter = Router({ mergeParams: true });

/** Yordamchi ustozda `req.perms` bor — u ko'chira olmaydi */
const ownerOnly: RequestHandler = (req, _res, next) => {
  if (req.groupAccess !== 'staff' || req.perms) throw new HttpError(403, uz.lessonMove.errors.onlyTeacher);
  next();
};
const actor = (req: Parameters<RequestHandler>[0]) => ({ id: req.auth!.userId, isAdmin: req.auth!.role === 'ADMIN' });

movesRouter.get('/', async (req, res) => {
  res.json(await upcomingMoves({ id: param(req, 'gid') }));
});

movesRouter.get('/options', ownerOnly, async (req, res) => {
  res.json(await moveOptions(param(req, 'gid')));
});

movesRouter.post('/', ownerOnly, async (req, res) => {
  res.status(201).json(await moveLesson(param(req, 'gid'), actor(req), lessonMoveSchema.parse(req.body)));
});

movesRouter.delete('/:id', ownerOnly, async (req, res) => {
  await cancelMove(param(req, 'gid'), actor(req), param(req, 'id'));
  res.status(204).end();
});
