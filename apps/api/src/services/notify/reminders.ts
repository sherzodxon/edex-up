import { prisma } from '@edex/db';
import { uz, lessonsOn } from '@edex/shared';
import { tashkentMoment } from '../face/rules';
import { notify } from './index';
import { groupPlan } from '../plan/core';
import { runStaffTaskReminders } from '../staff-tasks';
import { runTeacherTasks } from './tasks';
import { runLateTeacherAlerts } from '../checkin';
import { alertError } from '../../lib/alert';
import { movesSelect, slotsOnDay, studying } from '../../lib/selects';

export const REMIND_BEFORE_MIN = 30;
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Hozirdan keyingi 30 daqiqa ichida boshlanadigan bugungi darslar (sof funksiya). */
export function dueReminders<T extends { weekday: number; startTime: string }>(slots: T[], now: Date): T[] {
  const t = tashkentMoment(now);
  return slots.filter((s) => s.weekday === t.weekday && toMin(s.startTime) > t.minute && toMin(s.startTime) - t.minute <= REMIND_BEFORE_MIN);
}

/** Har daqiqada: dars eslatmasi ustoz va guruh o'quvchilariga (har slot uchun kuniga bir marta). */
export async function runLessonReminders(now = new Date()) {
  const { date } = tashkentMoment(now);
  if (await prisma.holiday.findUnique({ where: { date: new Date(date) } })) return;
  const rows = await prisma.scheduleSlot.findMany({
    where: { ...slotsOnDay(date), group: { status: 'ACTIVE' } },
    include: {
      moves: movesSelect,
      room: { select: { name: true } },
      group: {
        select: { id: true, name: true, teacherId: true, room: { select: { name: true } }, students: { where: studying, select: { studentId: true } } },
      },
    },
  });
  for (const s of dueReminders(lessonsOn(rows, date), now)) {
    const g = s.group;
    // bugungi mavzu (kurs rejasi bo'lsa) — eslatmaga qo'shiladi
    const topic = await groupPlan(g.id, { today: date })
      .then((p) => p.items.find((x) => x.state === 'today')?.title ?? null)
      .catch(() => null);
    await notify([...(g.teacherId ? [g.teacherId] : []), ...(s.assistantId ? [s.assistantId] : []), ...g.students.map((x) => x.studentId)], {
      kind: 'LESSON_REMINDER',
      title: uz.notify.reminderTitle(g.name),
      body: [uz.notify.reminderBody(s.startTime, s.room?.name ?? g.room?.name ?? null), topic && uz.notify.todayTopic(topic)].filter(Boolean).join('. '),
      data: { screen: 'group', id: g.id },
      dedupeKey: `reminder:${s.id}:${date}:${s.startTime}`,
    });
  }
}

export function startReminderJob() {
  if (process.env.REMINDERS_DISABLED === '1') return;
  // shortcut: bitta API nusxasida ishlaydi; bir nechta server bo'lsa dedupeKey takrorni to'xtatadi
  setInterval(() => runLessonReminders().catch((e) => alertError('reminders', e)), 60_000).unref();
  // ustoz eslatmalari va vazifa muddati — har 5 daqiqada (dedupeKey takrorni to'xtatadi)
  setInterval(() => runTeacherTasks().catch((e) => alertError('tasks', e)), 5 * 60_000).unref();
  setInterval(() => runStaffTaskReminders().catch((e) => alertError('staff-tasks', e)), 5 * 60_000).unref();
  // ustoz «keldim» bosmagan — kechikish ogohlantirishi (filial sozlamasidagi mezon)
  setInterval(() => runLateTeacherAlerts().catch((e) => alertError('late-teachers', e)), 5 * 60_000).unref();
}
