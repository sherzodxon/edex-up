/** Ochiq ariza sahifasi (token yo'q). Javob hech qachon raqam bazada borligini bildirmaydi. */
import { Router } from 'express';
import { prisma } from '@edex/db';
import { leadApplySchema, uz, type LeadFormInfo } from '@edex/shared';
import { HttpError } from '../lib/http';
import { FailCounter } from '../services/auth-rules';
import { branchSettings } from '../services/checkin';
import { applyLead } from '../services/leads';

export const applyRouter = Router();

// 15 daqiqada: bitta raqamdan 3 ta, bitta IP'dan 30 ta (o'quv markazi yoki maktab Wi-Fi'si umumiy bo'ladi)
const byPhone = new FailCounter(3);
const byIp = new FailCounter(30);

applyRouter.get('/', async (_req, res) => {
  const [b, courses] = await Promise.all([
    branchSettings(),
    prisma.course.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ]);
  res.json({ enabled: b.leadFormEnabled, courses: b.leadFormEnabled ? courses : [] } satisfies LeadFormInfo);
});

applyRouter.post('/', async (req, res) => {
  const { website, ...d } = leadApplySchema.parse(req.body);
  if (!(await branchSettings()).leadFormEnabled) throw new HttpError(409, uz.apply.closed);
  // Render oldida Cloudflare turadi: req.ip — har safar boshqa Cloudflare manzili, mijozniki shu sarlavhada (Cloudflare o'zi yozadi)
  const ip = req.get('cf-connecting-ip') ?? req.ip ?? '';
  if (byIp.blockedMinutes(ip) || byPhone.blockedMinutes(d.phone)) throw new HttpError(429, uz.apply.tooMany);
  byIp.fail(ip);
  byPhone.fail(d.phone);
  // bot tuzoqqa tushdi: xato aytilmaydi, lekin yozilmaydi
  if (!website) await applyLead(d);
  res.status(201).json({ ok: true });
});
