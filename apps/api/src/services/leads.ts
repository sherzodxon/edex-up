/** Lidlar doskasi. Har o'zgarish `LeadEvent` ga yoziladi (tarix va keyingi voronka hisoboti uchun). */
import { prisma, type Prisma } from '@edex/db';
import {
  addDays,
  addMonths,
  currentMonth,
  dayOf,
  formatDateOnly,
  formatDateTimeTashkent,
  formatPhone,
  leadFunnel,
  lessonsOn,
  monthOf,
  monthRange,
  placeBefore,
  sessionDates,
  todayTashkent,
  uz,
  type FoundationTrack,
  type LeadDetail,
  type LeadEventKind,
  type LeadGroupOption,
  type LeadLostReason,
  type LeadReport,
  type LeadRow,
  type LeadSource,
} from '@edex/shared';
import { audit } from '../lib/audit';
import { HttpError, notFound } from '../lib/http';
import { generatePassword, hashPassword } from '../lib/password';
import { movesSelect, personSelect } from '../lib/selects';
import { notifyPersonalExam, openPersonalExam, studentFoundation } from './foundation';
import { joinGroup } from './members';
import { adminIds, notifyLater } from './notify';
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
  course: { select: { id: true, name: true, isFoundation: true, foundationTrack: true } },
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
  student: {
    select: {
      ...personSelect,
      foundationExam: { select: { endsAt: true, attempts: { select: { finished: true, total: true, verdict: true }, orderBy: { number: 'desc' } } } },
    },
  },
  createdAt: true,
} satisfies Prisma.LeadSelect;

/** Doska tartibi bitta navbatda o'zgaradi: ikki admin bir vaqtda sursa ham o'rinlar chalkashmaydi. */
export const lockBoard = (tx: Tx) => tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('lead-board'))::text`;

export const stageList = (db: Tx | typeof prisma = prisma) => db.leadStage.findMany({ orderBy: [{ position: 'asc' }, { createdAt: 'asc' }], select: { id: true, name: true } });

export function logLead(tx: Tx, leadId: string, actorId: string | null, kind: LeadEventKind, text?: string | null, stages: { fromStageId?: string | null; toStageId?: string | null } = {}) {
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

/**
 * O'quvchi lidlarga qaytadi: yangi lid ochiladi, eskisi «O'quvchi bo'ldi»da qoladi (o'tgan oylar hisoboti o'zgarmaydi).
 * Doskada ochiq lidi bo'lsa ikkinchisi ochilmaydi, qaytgani o'shaning tarixiga yoziladi.
 */
export async function returnToLeads(tx: Tx, studentId: string, actorId: string, courseId: string | null, text: string | null) {
  await lockBoard(tx);
  const { studentProfile: p, ...u } = await tx.user.findUniqueOrThrow({
    where: { id: studentId },
    select: { firstName: true, lastName: true, phone: true, studentProfile: { select: { parentName: true, parentPhone: true, birthDate: true } } },
  });
  const phone = u.phone ?? p?.parentPhone ?? '';
  const [stage] = await stageList(tx);
  const old = await tx.lead.findFirst({
    where: { status: 'OPEN', OR: [{ studentId }, { phone, firstName: { equals: u.firstName, mode: 'insensitive' } }] },
    select: { id: true },
  });
  const { id } = old
    ? await tx.lead.update({ where: { id: old.id }, data: { studentId }, select: { id: true } })
    : await tx.lead.create({ data: { ...u, ...p, phone, courseId, studentId, stageId: stage.id, position: await topPosition(tx, stage.id) }, select: { id: true } });
  await logLead(tx, id, actorId, 'RETURNED', text, old ? {} : { toStageId: stage.id });
  return id;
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
  }, { timeout: 15_000 }); // boshqa admin surayotgan bo'lsa qulfni kutadi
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
    lead.student ?? prisma.user.findFirst({ where: { phone: lead.phone, role: 'STUDENT' }, select: personSelect }),
    prisma.lead.findMany({ where: { phone: lead.phone, id: { not: id } }, select: { id: true, firstName: true, lastName: true, status: true }, take: 10 }),
  ]);
  return serialize({ ...lead, existingStudent, samePhone, foundation: await studentFoundation(existingStudent?.id) });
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
        course: { select: { name: true, isFoundation: true, foundationTrack: true } },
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
      isFoundation: !!g.course?.isFoundation,
      track: g.course && !g.course.isFoundation ? (g.course.foundationTrack as FoundationTrack | null) : null,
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

type PersonInput = { studentId?: string; firstName: string; lastName: string; phone: string };
type ConvertInput = PersonInput & { groupId: string; joinedAt?: string };

/** Lidning akkaunti: tanlangan mavjud o'quvchi yoki yangisi. */
async function leadStudent(tx: Tx, lead: Awaited<ReturnType<typeof openLead>>, actorId: string, d: PersonInput, password: string, passwordHash: string) {
  if (d.studentId) {
    // faqat shu lidning o'zi (qaytgan o'quvchi) yoki raqamidagi o'quvchi: boshqa odam tasodifan qo'shilib ketmasin
    const u = await tx.user.findFirst({ where: { id: d.studentId, role: 'STUDENT', ...(d.studentId !== lead.studentId && { phone: lead.phone }) }, select: { id: true } });
    if (!u) throw notFound();
    await tx.user.update({ where: { id: u.id }, data: { isActive: true } });
    return u.id;
  }
  const taken = await tx.user.findUnique({ where: { phone: d.phone }, select: { role: true, firstName: true, lastName: true } });
  if (taken) throw new HttpError(409, taken.role === 'STUDENT' ? e.phoneTaken(`${taken.firstName} ${taken.lastName}`) : e.phoneUsed);
  const { firstName, lastName, phone } = d;
  const { parentName, parentPhone, birthDate } = lead;
  return (await createStudent(tx, actorId, { firstName, lastName, phone, parentName, parentPhone, birthDate: birthDate && dayOf(birthDate), status: 'ACTIVE' }, password, passwordHash)).id;
}

/** Guruhsiz Foundation imtihoni: akkaunt ochiladi, lid doskada qoladi. Vaqtni o'zgartirish ham shu yerda. */
export async function openLeadExam(id: string, actorId: string, d: PersonInput & { startsAt: string; endsAt: string }) {
  const password = generatePassword();
  const passwordHash = d.studentId ? '' : await hashPassword(password);
  const { exam, student } = await prisma.$transaction(async (tx) => {
    const lead = await openLead(tx, id);
    const studentId = await leadStudent(tx, lead, actorId, d, password, passwordHash);
    const exam = await openPersonalExam(tx, studentId, new Date(d.startsAt), new Date(d.endsAt), actorId);
    if (lead.studentId !== studentId) await tx.lead.update({ where: { id }, data: { studentId } });
    await logLead(tx, id, actorId, 'FOUNDATION', uz.leads.foundation.openedText(formatDateTimeTashkent(exam.startsAt), formatDateTimeTashkent(exam.endsAt)));
    await audit(tx, actorId, 'lead.foundation', 'Lead', id, { studentId, startsAt: d.startsAt, endsAt: d.endsAt, existing: !!d.studentId });
    return { exam, student: await tx.user.findUniqueOrThrow({ where: { id: studentId }, select: { id: true, phone: true } }) };
  });
  notifyPersonalExam(exam, student.id);
  await resyncStudentParents(student.id);
  return { studentId: student.id, login: student.phone, password: d.studentId ? undefined : password };
}

/** Lid → o'quvchi (yangi akkaunt yoki shu raqamli mavjudi) + guruh. Hammasi bitta tranzaksiyada. */
export async function convertLead(id: string, actorId: string, d: ConvertInput) {
  const password = generatePassword();
  const passwordHash = d.studentId ? '' : await hashPassword(password);
  const joinedAt = d.joinedAt ? new Date(`${d.joinedAt}T00:00:00+05:00`) : new Date();

  const student = await prisma.$transaction(async (tx) => {
    const lead = await openLead(tx, id);
    const group = await tx.group.findUnique({ where: { id: d.groupId }, select: { name: true, status: true } });
    if (group?.status !== 'ACTIVE') throw new HttpError(400, e.groupInactive);

    const studentId = await leadStudent(tx, lead, actorId, d, password, passwordHash);
    await joinGroup(tx, { groupId: d.groupId, studentId, joinedAt });
    await tx.lead.update({ where: { id }, data: { status: 'WON', closedAt: new Date(), studentId } });
    await logLead(tx, id, actorId, 'WON', group.name, { fromStageId: lead.stageId });
    await audit(tx, actorId, 'lead.convert', 'Lead', id, { studentId, groupId: d.groupId, joinedAt: d.joinedAt ?? null, existing: !!d.studentId });
    return tx.user.findUniqueOrThrow({ where: { id: studentId }, select: { id: true, phone: true } });
  });
  await resyncStudentParents(student.id);
  return { studentId: student.id, login: student.phone, password: d.studentId ? undefined : password };
}

type ApplyInput = { firstName: string; lastName: string; phone: string; courseId?: string | null; availability?: string | null; comment?: string | null; source: LeadSource };

/** Saytdan ariza. Shu raqam va ismli ochiq lid bo'lsa yangisi ochilmaydi — ariza uning tarixiga yoziladi. */
export async function applyLead({ comment, ...d }: ApplyInput) {
  const course = d.courseId ? await prisma.course.findFirst({ where: { id: d.courseId, isActive: true }, select: { id: true, name: true } }) : null;
  const again = await prisma.$transaction(async (tx) => {
    await lockBoard(tx);
    // bitta ota-ona raqamidan ikki farzand yozilishi mumkin — ism ham solishtiriladi
    const old = await tx.lead.findFirst({ where: { phone: d.phone, status: 'OPEN', firstName: { equals: d.firstName, mode: 'insensitive' } }, select: { id: true } });
    if (old) {
      await logLead(tx, old.id, null, 'APPLIED', [uz.leads.appliedAgain, course?.name, d.availability, comment].filter(Boolean).join(' · '));
      return true;
    }
    const [stage] = await stageList(tx);
    const lead = await tx.lead.create({ data: { ...d, courseId: course?.id ?? null, stageId: stage.id, position: await topPosition(tx, stage.id) }, select: { id: true } });
    await logLead(tx, lead.id, null, 'CREATED', stage.name, { toStageId: stage.id });
    await logLead(tx, lead.id, null, 'APPLIED', comment || uz.leads.appliedEmpty);
    return false;
  });
  notifyLater(await adminIds('LEADS'), {
    kind: 'TASK',
    title: again ? uz.leads.appliedAgain : uz.leads.appliedTitle,
    body: [`${d.firstName} ${d.lastName}`.trim(), formatPhone(d.phone), course?.name].filter(Boolean).join(' · '),
    data: { screen: 'leads' },
  });
}

const FLOW_MONTHS = 6;

/** Hisobot: shu davrda (oxirgi `months` oy, joriysi bilan) QO'SHILGAN lidlar taqdiri + oylar kesimi. */
export async function leadReport(months: number): Promise<LeadReport> {
  const month = currentMonth();
  const { start } = monthRange(addMonths(month, 1 - months));
  const n = Math.max(FLOW_MONTHS, months);
  const flowMonths = Array.from({ length: n }, (_, i) => addMonths(month, i + 1 - n));
  const flowStart = monthRange(flowMonths[0]).start;
  const [stages, leads, dates] = await Promise.all([
    stageList(),
    prisma.lead.findMany({
      where: { createdAt: { gte: start } },
      select: { status: true, stageId: true, source: true, lostReason: true, createdAt: true, closedAt: true, events: { where: { toStageId: { not: null } }, select: { toStageId: true } } },
    }),
    prisma.lead.findMany({ where: { OR: [{ createdAt: { gte: flowStart } }, { closedAt: { gte: flowStart } }] }, select: { status: true, createdAt: true, closedAt: true } }),
  ]);

  const names = new Map(stages.map((s) => [s.id, s.name]));
  const won = leads.filter((l) => l.status === 'WON');
  const lost = leads.filter((l) => l.status === 'LOST');
  const days = won.map((l) => (l.closedAt!.getTime() - l.createdAt.getTime()) / 86_400_000);

  const sources = new Map<LeadSource | null, { total: number; won: number }>();
  for (const l of leads) {
    const key = l.source as LeadSource | null;
    const row = sources.get(key) ?? { total: 0, won: 0 };
    row.total++;
    if (l.status === 'WON') row.won++;
    sources.set(key, row);
  }
  const reasons = new Map<LeadLostReason, number>();
  for (const l of lost) if (l.lostReason) reasons.set(l.lostReason as LeadLostReason, (reasons.get(l.lostReason as LeadLostReason) ?? 0) + 1);

  const flow = new Map(flowMonths.map((m) => [m, { month: m, created: 0, won: 0, lost: 0 }]));
  for (const l of dates) {
    const c = flow.get(monthOf(l.createdAt));
    if (c) c.created++;
    const x = l.closedAt && flow.get(monthOf(l.closedAt));
    if (x && l.status !== 'OPEN') x[l.status === 'WON' ? 'won' : 'lost']++;
  }

  return {
    total: leads.length,
    won: won.length,
    lost: lost.length,
    open: leads.length - won.length - lost.length,
    daysToWon: days.length ? Math.round((days.reduce((a, b) => a + b, 0) / days.length) * 10) / 10 : null,
    funnel: leadFunnel(
      stages.map((s) => s.id),
      leads.map((l) => ({ status: l.status, stageId: l.stageId, visited: l.events.map((x) => x.toStageId) })),
    ).map((x) => ({ ...x, name: names.get(x.id)! })),
    sources: [...sources].map(([source, x]) => ({ source, ...x })).sort((a, b) => b.total - a.total),
    reasons: [...reasons].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    flow: [...flow.values()],
  };
}
