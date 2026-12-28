import { Router } from 'express';
import { prisma, type Prisma } from '@edex/db';
import {
  leadClosedQuerySchema,
  leadConvertSchema,
  leadCreateSchema,
  leadFormSchema,
  leadFoundationSchema,
  leadHistoryQuerySchema,
  leadLoseSchema,
  leadMoveSchema,
  leadNoteSchema,
  leadReportQuerySchema,
  leadStagesSchema,
  leadTrialSchema,
  leadUpdateSchema,
  formatPhone,
  monthRange,
  uz,
  type LeadBoard,
} from '@edex/shared';
import { audit } from '../../lib/audit';
import { dateOrNull, HttpError, notFound, paged } from '../../lib/http';
import { personSelect } from '../../lib/selects';
import { convertLead, leadDetail, leadGroups, leadReport, leadSelect, lockBoard, logLead, moveLead, openLead, openLeadExam, saveStages, setTrial, stageList, topPosition, toRows } from '../../services/leads';
import { reopenAttempt } from '../../services/foundation';
import { branchSettings } from '../../services/checkin';
import { notifyLater } from '../../services/notify';

export const leadsRouter = Router();
const e = uz.leads.errors;

/** Doska: barcha ochiq lidlar (qidiruv va filtr brauzerda). shortcut: bir necha ming ochiq lidda ustun bo'yicha sahifalash kerak bo'ladi. */
leadsRouter.get('/', async (_req, res) => {
  const [stages, leads] = await Promise.all([
    stageList(),
    prisma.lead.findMany({ where: { status: 'OPEN' }, select: leadSelect, orderBy: [{ position: 'asc' }, { createdAt: 'desc' }] }),
  ]);
  res.json({ stages, leads: toRows(leads) } satisfies LeadBoard);
});

const leadSearch = (q?: string) =>
  (q?.split(/\s+/).filter(Boolean) ?? []).map((w): Prisma.LeadWhereInput => {
    const digits = w.replace(/\D/g, '');
    return {
      OR: [
        { firstName: { contains: w, mode: 'insensitive' } },
        { lastName: { contains: w, mode: 'insensitive' } },
        ...(digits ? [{ phone: { contains: digits } }] : []),
      ],
    };
  });

leadsRouter.get('/closed', async (req, res) => {
  const q = leadClosedQuerySchema.parse(req.query);
  const where = { status: q.status, AND: leadSearch(q.q) };
  res.json(
    await paged(
      q,
      (p) => prisma.lead.findMany({ where, select: leadSelect, orderBy: [{ closedAt: 'desc' }, { id: 'desc' }], ...p }),
      () => prisma.lead.count({ where }),
    ),
  );
});

/** Tarix: barcha lidlar bo'yicha kim, qachon, nima qilgani (yopilganlari ham) */
leadsRouter.get('/history', async (req, res) => {
  const q = leadHistoryQuerySchema.parse(req.query);
  const range = q.month && monthRange(q.month);
  const where: Prisma.LeadEventWhereInput = {
    kind: q.kind,
    ...(range && { createdAt: { gte: range.start, lt: range.end } }),
    ...(q.q && { lead: { AND: leadSearch(q.q) } }),
  };
  res.json(
    await paged(
      q,
      (p) =>
        prisma.leadEvent.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { id: true, kind: true, text: true, createdAt: true, actor: { select: personSelect }, lead: { select: { id: true, firstName: true, lastName: true, phone: true, status: true } } },
          ...p,
        }),
      () => prisma.leadEvent.count({ where }),
    ),
  );
});

leadsRouter.get('/groups', async (_req, res) => {
  res.json(await leadGroups());
});

/** Mas'ul bo'lishi mumkin bo'lganlar: adminlar va ustozlar */
leadsRouter.get('/staff', async (_req, res) => {
  res.json(await prisma.user.findMany({ where: { role: { in: ['ADMIN', 'TEACHER'] }, isActive: true }, select: { ...personSelect, role: true }, orderBy: [{ role: 'asc' }, { firstName: 'asc' }] }));
});

leadsRouter.get('/report', async (req, res) => {
  res.json(await leadReport(leadReportQuerySchema.parse(req.query).months));
});

/** Ochiq ariza sahifasi (/ariza) yoqilganmi */
leadsRouter.get('/form', async (_req, res) => {
  res.json({ enabled: (await branchSettings()).leadFormEnabled });
});

leadsRouter.put('/form', async (req, res) => {
  const { enabled } = leadFormSchema.parse(req.body);
  await prisma.branchSettings.upsert({ where: { id: 1 }, create: { id: 1, leadFormEnabled: enabled }, update: { leadFormEnabled: enabled } });
  await audit(prisma, req.auth!.userId, 'lead.form', 'BranchSettings', '1', { enabled });
  res.json({ enabled });
});

leadsRouter.put('/stages', async (req, res) => {
  const { stages } = leadStagesSchema.parse(req.body);
  res.json(await saveStages(req.auth!.userId, stages));
});

leadsRouter.post('/', async (req, res) => {
  const { stageId, note, birthDate, ...d } = leadCreateSchema.parse(req.body);
  const actorId = req.auth!.userId;
  const lead = await prisma.$transaction(async (tx) => {
    await lockBoard(tx);
    const stages = await stageList(tx);
    const stage = stageId ? stages.find((s) => s.id === stageId) : stages[0];
    if (!stage) throw notFound();
    const l = await tx.lead.create({ data: { ...d, birthDate: dateOrNull(birthDate), stageId: stage.id, position: await topPosition(tx, stage.id) }, select: { id: true } });
    await logLead(tx, l.id, actorId, 'CREATED', stage.name, { toStageId: stage.id });
    if (note) await logLead(tx, l.id, actorId, 'NOTE', note);
    return l;
  });
  res.status(201).json(lead);
});

leadsRouter.get('/:id', async (req, res) => {
  res.json(await leadDetail(req.params.id));
});

leadsRouter.patch('/:id', async (req, res) => {
  const id = req.params.id;
  const actorId = req.auth!.userId;
  const { birthDate, assigneeId, ...d } = leadUpdateSchema.parse(req.body);
  const assignee = assigneeId ? await prisma.user.findFirst({ where: { id: assigneeId, role: { in: ['ADMIN', 'TEACHER'] }, isActive: true }, select: personSelect }) : null;
  if (assigneeId && !assignee) throw notFound();

  const { lead, assigned } = await prisma.$transaction(async (tx) => {
    const old = await openLead(tx, id);
    const lead = await tx.lead.update({ where: { id }, data: { ...d, birthDate: dateOrNull(birthDate), assigneeId } });
    const assigned = assigneeId !== undefined && assigneeId !== old.assigneeId;
    if (assigned) await logLead(tx, id, actorId, 'ASSIGNED', assignee ? `${assignee.firstName} ${assignee.lastName}` : uz.leads.noAssignee);
    return { lead, assigned };
  });
  if (assigned && assignee && assignee.id !== actorId) {
    notifyLater([assignee.id], { kind: 'TASK', title: uz.leads.assignedTitle, body: `${lead.firstName} ${lead.lastName}`.trim() + ` · ${formatPhone(lead.phone)}` });
  }
  res.json(await leadDetail(id));
});

leadsRouter.post('/:id/move', async (req, res) => {
  const { stageId, beforeId } = leadMoveSchema.parse(req.body);
  await moveLead(req.params.id, req.auth!.userId, stageId, beforeId);
  res.status(204).end();
});

leadsRouter.post('/:id/notes', async (req, res) => {
  const { text } = leadNoteSchema.parse(req.body);
  const lead = await prisma.lead.findUnique({ where: { id: req.params.id }, select: { id: true } });
  if (!lead) throw notFound();
  await prisma.$transaction((tx) => logLead(tx, lead.id, req.auth!.userId, 'NOTE', text));
  res.status(201).json(await leadDetail(lead.id));
});

leadsRouter.put('/:id/trial', async (req, res) => {
  await setTrial(req.params.id, req.auth!.userId, leadTrialSchema.parse(req.body).trial);
  res.json(await leadDetail(req.params.id));
});

leadsRouter.post('/:id/convert', async (req, res) => {
  const d = leadConvertSchema.parse(req.body);
  // Generatsiya qilingan parol faqat shu javobda, bir marta.
  res.set('Cache-Control', 'no-store').status(201).json(await convertLead(req.params.id, req.auth!.userId, d));
});

/** Guruhsiz Foundation imtihonini ochish yoki vaqtini o'zgartirish */
leadsRouter.put('/:id/foundation', async (req, res) => {
  const d = leadFoundationSchema.parse(req.body);
  res.set('Cache-Control', 'no-store').json(await openLeadExam(req.params.id, req.auth!.userId, d));
});

/** Qoidabuzarlik bilan yopilgan guruhsiz imtihonni qayta ochish */
leadsRouter.post('/:id/foundation/reopen', async (req, res) => {
  const lead = await prisma.lead.findUnique({ where: { id: req.params.id }, select: { studentId: true } });
  if (!lead?.studentId) throw notFound();
  await reopenAttempt({ studentId: lead.studentId }, lead.studentId, req.auth!);
  res.json(await leadDetail(req.params.id));
});

leadsRouter.post('/:id/lose', async (req, res) => {
  const { reason, note } = leadLoseSchema.parse(req.body);
  const id = req.params.id;
  await prisma.$transaction(async (tx) => {
    const lead = await openLead(tx, id);
    await tx.lead.update({ where: { id }, data: { status: 'LOST', lostReason: reason, lostNote: note ?? null, closedAt: new Date() } });
    await logLead(tx, id, req.auth!.userId, 'LOST', [uz.leads.reasons[reason], note].filter(Boolean).join(' — '), { fromStageId: lead.stageId });
  });
  res.status(204).end();
});

leadsRouter.post('/:id/reopen', async (req, res) => {
  const id = req.params.id;
  await prisma.$transaction(async (tx) => {
    await lockBoard(tx);
    const stages = await stageList(tx);
    const lead = await tx.lead.findUnique({ where: { id }, select: { status: true, stageId: true } });
    if (!lead) throw notFound();
    if (lead.status !== 'LOST') throw new HttpError(409, e.notLost);
    const stage = stages.find((s) => s.id === lead.stageId) ?? stages[0];
    await tx.lead.update({
      where: { id },
      data: { status: 'OPEN', lostReason: null, lostNote: null, closedAt: null, stageId: stage.id, stageAt: new Date(), position: await topPosition(tx, stage.id) },
    });
    await logLead(tx, id, req.auth!.userId, 'REOPENED', stage.name, { toStageId: stage.id });
  });
  res.status(204).end();
});

leadsRouter.delete('/:id', async (req, res) => {
  await prisma.$transaction(async (tx) => {
    const l = await tx.lead.delete({ where: { id: req.params.id } });
    await audit(tx, req.auth!.userId, 'lead.delete', 'Lead', l.id, { name: `${l.firstName} ${l.lastName}`.trim(), status: l.status });
  });
  res.status(204).end();
});
