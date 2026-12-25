/** Lidlar doskasi. Har o'zgarish `LeadEvent` ga yoziladi (tarix va keyingi voronka hisoboti uchun). */
import { prisma, type Prisma } from '@edex/db';
import {
  addDays,
  dayOf,
  formatDateOnly,
  lessonsOn,
  placeBefore,
  sessionDates,
  todayTashkent,
  uz,
  type LeadDetail,
  type LeadEventKind,
  type LeadGroupOption,
  type LeadRow,
} from '@edex/shared';
import { audit } from '../lib/audit';
import { HttpError, notFound } from '../lib/http';
import { generatePassword, hashPassword } from '../lib/password';
import { movesSelect, personSelect } from '../lib/selects';
import { createStudent } from './users';
import { resyncStudentParents } from './telegram/links';

const e = uz.leads.errors;
type Tx = Prisma.TransactionClient;

export const leadSelect = {
  id: true,
  firstName: true,
  lastName: true,
  phone: true,
  parentName: true,
  parentPhone: true,
  birthDate: true,
  courseId: true,
  course: { select: { id: true, name: true } },
  source: true,
  school: true,
  district: true,
  availability: true,
  status: true,
  stageId: true,
  stageAt: true,
  assignee: { select: personSelect },
  trialDate: true,
  trialGroup: { select: { id: true, name: true } },
  lostReason: true,
  lostNote: true,
  closedAt: true,
  student: { select: personSelect },
  createdAt: true,
} satisfies Prisma.LeadSelect;

/** Doska tartibi bitta navbatda o'zgaradi: ikki admin bir vaqtda sursa ham o'rinlar chalkashmaydi. */
export const lockBoard = (tx: Tx) => tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('lead-board'))::text`;

export const stageList = (db: Tx | typeof prisma = prisma) => db.leadStage.findMany({ orderBy: [{ position: 'asc' }, { createdAt: 'asc' }], select: { id: true, name: true } });

export function logLead(tx: Tx, leadId: string, actorId: string, kind: LeadEventKind, text?: string | null, stages: { fromStageId?: string | null; toStageId?: string | null } = {}) {
  return tx.leadEvent.create({ data: { leadId, actorId, kind, text: text ?? null, ...stages } });
}

/** Yangi (yoki qaytarilgan) lid ustun boshiga tushadi. */
export async function topPosition(tx: Tx, stageId: string) {
  const { _min } = await tx.lead.aggregate({ where: { status: 'OPEN', stageId }, _min: { position: true } });
  return (_min.position ?? 1) - 1;
}

/** Ochiq lidni qulflab oladi: ikki marta aylantirish yoki yopilganini surish mumkin emas. */
export async function openLead(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM "Lead" WHERE id = ${id} FOR UPDATE`;
  const lead = await tx.lead.findUnique({ where: { id } });
  if (!lead) throw notFound();
  if (lead.status !== 'OPEN') throw new HttpError(409, e.closed);
  return lead;
}

export async function moveLead(id: string, actorId: string, stageId: string, beforeId: string | null) {
  await prisma.$transaction(async (tx) => {
    await lockBoard(tx);
    const lead = await openLead(tx, id);
    const stage = await tx.leadStage.findUnique({ where: { id: stageId } });
    if (!stage) throw notFound();
    const column = await tx.lead.findMany({ where: { status: 'OPEN', stageId }, orderBy: [{ position: 'asc' }, { createdAt: 'desc' }], select: { id: true } });
    const ids = placeBefore(column.map((l) => l.id), id, beforeId);
    if (lead.stageId !== stageId) {
      await tx.lead.update({ where: { id }, data: { stageId, stageAt: new Date() } });
      await logLead(tx, id, actorId, 'MOVED', stage.name, { fromStageId: lead.stageId, toStageId: stageId });
    }
    await tx.$executeRaw`UPDATE "Lead" l SET position = v.pos FROM unnest(${ids}::text[], ${ids.map((_, i) => i)}::int[]) AS v(id, pos) WHERE l.id = v.id`;
  });
}

/** Ustunlarni to'liq almashtirish. O'chirilgan ustundagi lidlar birinchi ustunga o'tadi — hech qachon yo'qolmaydi. */
export async function saveStages(actorId: string, next: { id?: string; name: string }[]) {
  return prisma.$transaction(async (tx) => {
    await lockBoard(tx);
    const old = await stageList(tx);
    const known = new Set(old.map((s) => s.id));
    const keep = next.flatMap((s) => (s.id ? [s.id] : []));
    if (keep.some((id) => !known.has(id)) || new Set(keep).size !== keep.length) throw new HttpError(409, e.stagesChanged);

    const saved: { id: string; name: string }[] = [];
    for (const [position, s] of next.entries()) {
      const data = { name: s.name, position };
      saved.push(s.id ? await tx.leadStage.update({ where: { id: s.id }, data }) : await tx.leadStage.create({ data }));
    }
    const gone = old.filter((s) => !keep.includes(s.id)).map((s) => s.id);
    if (gone.length) {
      const first = saved[0];
      const moved = await tx.lead.findMany({ where: { status: 'OPEN', stageId: { in: gone } }, select: { id: true, stageId: true } });
      await tx.lead.updateMany({ where: { id: { in: moved.map((l) => l.id) } }, data: { stageId: first.id, stageAt: new Date() } });
      await tx.leadEvent.createMany({
        data: moved.map((l) => ({ leadId: l.id, actorId, kind: 'MOVED' satisfies LeadEventKind, text: first.name, fromStageId: l.stageId, toStageId: first.id })),
      });
      await tx.leadStage.deleteMany({ where: { id: { in: gone } } });
    }
    await audit(tx, actorId, 'lead.stages', 'LeadStage', null, { stages: saved.map((s) => s.name), removed: gone.length });
    return stageList(tx);
  });
}

export async function leadDetail(id: string): Promise<LeadDetail> {
  const lead = await prisma.lead.findUnique({
    where: { id },
    select: { ...leadSelect, events: { orderBy: { createdAt: 'desc' }, select: { id: true, kind: true, text: true, createdAt: true, actor: { select: personSelect } } } },
  });
  if (!lead) throw notFound();
  const [existingStudent, samePhone] = await Promise.all([
    prisma.user.findFirst({ where: { phone: lead.phone, role: 'STUDENT' }, select: personSelect }),
    prisma.lead.findMany({ where: { phone: lead.phone, id: { not: id } }, select: { id: true, firstName: true, lastName: true, status: true }, take: 10 }),
  ]);
  return serialize({ ...lead, existingStudent, samePhone });
}

/** Prisma Date'lari javobda ISO satr bo'ladi (JSON), tipni shunga moslaydi. */
export const serialize = <T>(row: unknown) => row as T;
export const toRows = (rows: Prisma.LeadGetPayload<{ select: typeof leadSelect }>[]) => serialize<LeadRow[]>(rows);

const TRIAL_DAYS = 45;

/** Lidni yozish mumkin bo'lgan guruhlar: yaqin dars kunlari (ko'chirishlar va dam olish kunlari hisobga olingan). */
export async function leadGroups(where: Prisma.GroupWhereInput = {}): Promise<LeadGroupOption[]> {
  const today = todayTashkent();
  const last = addDays(today, TRIAL_DAYS);
  const [groups, holidays] = await Promise.all([
    prisma.group.findMany({
      where: { ...where, status: 'ACTIVE' },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        courseId: true,
        startDate: true,
        endDate: true,
        course: { select: { name: true } },
        teacher: { select: { firstName: true, lastName: true } },
        room: { select: { capacity: true } },
        slots: { select: { weekday: true, startTime: true, endTime: true, moves: movesSelect }, orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }] },
        _count: { select: { students: { where: { leftAt: null } } } },
      },
    }),
    prisma.holiday.findMany({ where: { date: { gte: new Date(today), lte: new Date(last) } }, select: { date: true } }),
  ]);
  const off = new Set(holidays.map((h) => dayOf(h.date)));
  const now = Date.now();
  return groups.map((g) => {
    // bugungi darsi tugagan guruhga bugunga yozib bo'lmaydi
    const over = lessonsOn(g.slots, today).every((s) => new Date(`${today}T${s.endTime}:00+05:00`).getTime() <= now);
    const from = over ? addDays(today, 1) : today;
    const start = dayOf(g.startDate) > from ? dayOf(g.startDate) : from;
    return {
      id: g.id,
      name: g.name,
      courseId: g.courseId,
      course: g.course?.name ?? null,
      teacher: g.teacher ? `${g.teacher.firstName} ${g.teacher.lastName}` : null,
      students: g._count.students,
      capacity: g.room?.capacity ?? null,
      slots: g.slots.map(({ weekday, startTime, endTime }) => ({ weekday, startTime, endTime })),
      dates: sessionDates(g.slots, start, 12, off, g.endDate && dayOf(g.endDate)),
    };
  });
}

export async function setTrial(id: string, actorId: string, d: { groupId: string; date: string } | null) {
  const group = d && (await leadGroups({ id: d.groupId }))[0];
  if (d && !group) throw new HttpError(400, e.groupInactive);
  if (d && !group!.dates.includes(d.date)) throw new HttpError(400, e.noLesson);
  await prisma.$transaction(async (tx) => {
    await openLead(tx, id);
    await tx.lead.update({ where: { id }, data: { trialGroupId: d?.groupId ?? null, trialDate: d ? new Date(d.date) : null } });
    await logLead(tx, id, actorId, 'TRIAL', d ? `${group!.name} · ${formatDateOnly(d.date)}` : uz.leads.trialClear);
  });
}

type ConvertInput = { groupId: string; joinedAt?: string; studentId?: string; firstName: string; lastName: string; phone: string };

/** Lid → o'quvchi (yangi akkaunt yoki shu raqamli mavjudi) + guruh. Hammasi bitta tranzaksiyada. */
export async function convertLead(id: string, actorId: string, d: ConvertInput) {
  const password = generatePassword();
  const passwordHash = d.studentId ? '' : await hashPassword(password);
  const joinedAt = d.joinedAt ? new Date(`${d.joinedAt}T00:00:00+05:00`) : new Date();

  const student = await prisma.$transaction(async (tx) => {
    const lead = await openLead(tx, id);
    const group = await tx.group.findUnique({ where: { id: d.groupId }, select: { name: true, status: true } });
    if (group?.status !== 'ACTIVE') throw new HttpError(400, e.groupInactive);

    let studentId = d.studentId;
    if (studentId) {
      // faqat shu lidning raqamidagi o'quvchi: boshqa odam tasodifan qo'shilib ketmasin
      const u = await tx.user.findFirst({ where: { id: studentId, role: 'STUDENT', phone: lead.phone }, select: { id: true } });
      if (!u) throw notFound();
      if (await tx.groupStudent.findFirst({ where: { groupId: d.groupId, studentId, leftAt: null } })) throw new HttpError(409, e.alreadyInGroup);
      // ketgan yoki muzlatilgan o'quvchi qaytdi
      await tx.user.update({ where: { id: studentId }, data: { isActive: true, studentProfile: { upsert: { create: {}, update: { status: 'ACTIVE' } } } } });
    } else {
      const taken = await tx.user.findUnique({ where: { phone: d.phone }, select: { role: true, firstName: true, lastName: true } });
      if (taken) throw new HttpError(409, taken.role === 'STUDENT' ? e.phoneTaken(`${taken.firstName} ${taken.lastName}`) : e.phoneUsed);
      const { parentName, parentPhone, birthDate } = lead;
      studentId = (await createStudent(tx, actorId, { ...d, parentName, parentPhone, birthDate: birthDate && dayOf(birthDate), status: 'ACTIVE' }, password, passwordHash)).id;
    }

    await tx.groupStudent.upsert({
      where: { groupId_studentId: { groupId: d.groupId, studentId } },
      create: { groupId: d.groupId, studentId, joinedAt },
      update: { leftAt: null, joinedAt },
    });
    await tx.lead.update({ where: { id }, data: { status: 'WON', closedAt: new Date(), studentId } });
    await logLead(tx, id, actorId, 'WON', group.name, { fromStageId: lead.stageId });
    await audit(tx, actorId, 'lead.convert', 'Lead', id, { studentId, groupId: d.groupId, joinedAt: d.joinedAt ?? null, existing: !!d.studentId });
    return tx.user.findUniqueOrThrow({ where: { id: studentId }, select: { id: true, phone: true } });
  });
  await resyncStudentParents(student.id);
  return { studentId: student.id, login: student.phone, password: d.studentId ? undefined : password };
}
