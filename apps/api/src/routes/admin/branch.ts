import { Router } from 'express';
import { prisma } from '@edex/db';
import {
  branchSettingsSchema,
  dateQuerySchema,
  festivalMessageSchema,
  FESTIVALS,
  hayitSchema,
  supportSchema,
  uz,
  type AdminCheckIn,
  type BranchSettingsDto,
  type FestivalId,
  type FestivalMessages,
  type SupportInfo,
} from '@edex/shared';
import { audit } from '../../lib/audit';
import { notFound } from '../../lib/http';
import { branchSettings, hayitDates } from '../../services/checkin';

/** Filial joylashuvi («keldim/ketdim» hududi, ustoz kechikish mezoni) va qaydlar. */
export const branchRouter = Router();

const dto = (b: BranchSettingsDto): BranchSettingsDto => ({
  latitude: b.latitude,
  longitude: b.longitude,
  radiusM: b.radiusM,
  teacherLateMinutes: b.teacherLateMinutes,
});

branchRouter.get('/branch', async (_req, res) => {
  res.json(dto(await branchSettings()));
});

branchRouter.put('/branch', async (req, res) => {
  const d = branchSettingsSchema.parse(req.body);
  const b = await prisma.branchSettings.upsert({ where: { id: 1 }, create: { id: 1, ...d }, update: d });
  await audit(prisma, req.auth!.userId, 'branch.update', 'BranchSettings', '1', d);
  res.json(dto(b));
});

/** Kirish sahifasidagi «Parolni unutdingizmi?» havolasi */
branchRouter.put('/support', async (req, res) => {
  const { telegram } = supportSchema.parse(req.body);
  await prisma.branchSettings.upsert({ where: { id: 1 }, create: { id: 1, supportTelegram: telegram }, update: { supportTelegram: telegram } });
  await audit(prisma, req.auth!.userId, 'support.update', 'BranchSettings', '1', { telegram });
  res.json({ telegram } satisfies SupportInfo);
});

/** Hayit sanalari — bayram bezagi uchun (utils/festival.ts) */
branchRouter.get('/hayit', async (_req, res) => {
  res.json(await hayitDates());
});

branchRouter.put('/hayit', async (req, res) => {
  const d = hayitSchema.parse(req.body);
  const data = { ramazonDate: d.ramazon && new Date(d.ramazon), qurbonDate: d.qurbon && new Date(d.qurbon) };
  await prisma.branchSettings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
  await audit(prisma, req.auth!.userId, 'hayit.update', 'BranchSettings', '1', d);
  res.json(d);
});

const festivalMessages = async (): Promise<FestivalMessages> =>
  Object.fromEntries((await prisma.festivalText.findMany()).map(({ id, title, text }) => [id, { title, text }]));

/** Bayram tabriklari: faqat o'zgartirilgan matnlar saqlanadi, standartiga qaytarilsa yozuv o'chadi */
branchRouter.get('/festivals', async (_req, res) => {
  res.json(await festivalMessages());
});

branchRouter.put('/festivals/:id', async (req, res) => {
  const { id } = req.params;
  if (!Object.hasOwn(FESTIVALS, id)) throw notFound();
  const d = festivalMessageSchema.parse(req.body);
  const standard = uz.festival[id as FestivalId];
  if (d.title === standard.title && d.text === standard.text) await prisma.festivalText.deleteMany({ where: { id } });
  else await prisma.festivalText.upsert({ where: { id }, create: { id, ...d }, update: d });
  await audit(prisma, req.auth!.userId, 'festival.update', 'FestivalText', id, d);
  res.json(await festivalMessages());
});

branchRouter.get('/checkins', async (req, res) => {
  const { date } = dateQuerySchema.parse(req.query);
  const gte = new Date(`${date}T00:00:00+05:00`);
  const rows = await prisma.checkIn.findMany({
    where: { at: { gte, lt: new Date(gte.getTime() + 24 * 3600_000) } },
    orderBy: { at: 'desc' },
    select: {
      id: true,
      kind: true,
      at: true,
      distanceM: true,
      accuracyM: true,
      lateMinutes: true,
      groups: true,
      user: { select: { id: true, firstName: true, lastName: true, role: true } },
    },
  });
  res.json(rows.map((r): AdminCheckIn => ({ ...r, at: r.at.toISOString() })));
});
