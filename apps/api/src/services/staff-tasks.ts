/** Xodimlar vazifalari: admin beradi, xodim bajarildi deb belgilaydi. O'quvchi vazifalari bilan aralashtirilmasin (`services/tasks`). */
import { prisma, type Prisma } from '@edex/db';
import { adminCan, formatDateOnly, todayTashkent, uz, type StaffTaskRow } from '@edex/shared';
import { notFound } from '../lib/http';
import { personSelect } from '../lib/selects';
import { tashkentMoment } from './face/rules';
import { notify, notifyLater } from './notify';

const t = uz.staffTasks;
const DONE_LIMIT = 100;
const OPEN_LIMIT = 500;
const REMIND_FROM_MIN = 9 * 60;

export const staffTaskSelect = {
  id: true,
  title: true,
  note: true,
  dueDate: true,
  doneAt: true,
  assignee: { select: personSelect },
  createdBy: { select: personSelect },
} as const;
type Row = Prisma.StaffTaskGetPayload<{ select: typeof staffTaskSelect }>;
export const toTaskRow = (r: Row): StaffTaskRow => ({ ...r, dueDate: r.dueDate.toISOString().slice(0, 10), doneAt: r.doneAt?.toISOString() ?? null });

export async function allTasks(done: boolean) {
  const rows = await prisma.staffTask.findMany({
    where: { doneAt: done ? { not: null } : null },
    select: staffTaskSelect,
    orderBy: done ? { doneAt: 'desc' } : [{ dueDate: 'asc' }, { createdAt: 'asc' }],
    take: done ? DONE_LIMIT : OPEN_LIMIT,
  });
  return rows.map(toTaskRow);
}

/** O'ziniki: bajarilmaganlari va bugun bajarganlari (adashib bosilsa qaytarish uchun) */
export async function myTasks(userId: string) {
  const rows = await prisma.staffTask.findMany({
    where: { assigneeId: userId, OR: [{ doneAt: null }, { doneAt: { gte: new Date(`${todayTashkent()}T00:00:00+05:00`) } }] },
    select: staffTaskSelect,
    orderBy: [{ doneAt: { sort: 'asc', nulls: 'first' } }, { dueDate: 'asc' }, { createdAt: 'asc' }],
    take: DONE_LIMIT,
  });
  return rows.map(toTaskRow);
}

export async function giveTask(d: { title: string; note?: string | null; dueDate: string; assigneeIds: string[] }, byId: string) {
  const ids = [...new Set(d.assigneeIds)];
  const staff = await prisma.user.findMany({ where: { id: { in: ids }, role: { in: ['ADMIN', 'TEACHER'] }, isActive: true }, select: { id: true } });
  if (staff.length !== ids.length) throw notFound();
  await prisma.staffTask.createMany({ data: ids.map((assigneeId) => ({ title: d.title, note: d.note, dueDate: new Date(d.dueDate), assigneeId, createdById: byId })) });
  notifyLater(ids.filter((id) => id !== byId), { kind: 'TASK', title: t.notifyNew, body: t.notifyNewBody(d.title, formatDateOnly(d.dueDate)), data: { screen: 'tasks' } });
  return ids.length;
}

/** Bajarildi / qaytarish. Xodim — faqat o'zinikini, vazifa beradigan admin — hammanikini. Bergan odamga xabar faqat holat o'zgarganda. */
export async function setTaskDone(id: string, done: boolean, by: NonNullable<Express.Request['auth']>) {
  const where = { id, ...(!adminCan(by, 'TASKS') && { assigneeId: by.userId }) };
  const changed = await prisma.staffTask.updateMany({ where: { ...where, doneAt: done ? null : { not: null } }, data: { doneAt: done ? new Date() : null } });
  const task = await prisma.staffTask.findFirst({ where, select: staffTaskSelect });
  if (!task) throw notFound();
  if (changed.count && done && task.createdBy && task.createdBy.id !== by.userId)
    notifyLater([task.createdBy.id], { kind: 'TASK', title: t.notifyDone(`${task.assignee.firstName} ${task.assignee.lastName}`), body: task.title, data: { screen: 'tasks' } });
  return toTaskRow(task);
}

/** Muddat kuni soat 9:00 dan: hali bajarilmagan bo'lsa bir marta eslatiladi (bugun berilgani — darrov xabar olgan, eslatilmaydi) */
export async function runStaffTaskReminders(now = new Date()) {
  const { date, minute } = tashkentMoment(now);
  if (minute < REMIND_FROM_MIN) return;
  const rows = await prisma.staffTask.findMany({
    where: { doneAt: null, dueDate: new Date(date), createdAt: { lt: new Date(`${date}T00:00:00+05:00`) } },
    select: { id: true, title: true, assigneeId: true },
  });
  for (const r of rows) await notify([r.assigneeId], { kind: 'TASK', title: t.notifyToday, body: r.title, data: { screen: 'tasks' }, dedupeKey: `staff-task:${r.id}:${date}` });
}
