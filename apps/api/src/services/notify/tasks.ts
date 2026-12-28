/**
 * Ustozga eslatmalar (TASK) va o'quvchiga muddat eslatmasi:
 * - dars tugaganidan 30 daqiqa o'tib davomat, baho, uy vazifasi (berilmagan / tekshirilmagan) yo'q — guruh ustozi
 *   (+ ruxsati bor yordamchi, darsni o'tgan yordamchi); hamma kelmagan darsda faqat davomat so'raladi;
 * - oy oxiri (20, 24, 27 va oxirgi 2 kun) — oylik imtihon tuzilmagan/rejalashtirilmagan;
 * - vazifa muddatiga 24 soatdan kam qoldi, topshirilmagan — o'quvchi.
 * Har biri dedupeKey bilan — qayta ishga tushsa takrorlanmaydi.
 */
import { prisma } from '@edex/db';
import { currentMonth, formatDateTimeTashkent, uz, type AssistantPermission, lessonsOn } from '@edex/shared';
import { tashkentMoment } from '../face/rules';
import { notify } from './index';
import { movesSelect, slotsOnDay, studying } from '../../lib/selects';

export const AFTER_LESSON_MIN = 30;
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Bugungi, tugaganiga ≥30 daqiqa bo'lgan darslar (sof funksiya). */
export function finishedLessons<T extends { weekday: number; endTime: string }>(slots: T[], now: Date): T[] {
  const t = tashkentMoment(now);
  return slots.filter((s) => s.weekday === t.weekday && t.minute - toMin(s.endTime) >= AFTER_LESSON_MIN);
}

/** Oy oxiri eslatma kunlari: 20, 24, 27 va oxirgi ikki kun; qaytadi — oy tugashiga qolgan kun yoki null. */
export function examReminderDay(date: string): number | null {
  const [y, m, d] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [20, 24, 27, last - 1, last].includes(d) ? last - d : null;
}

/** Guruh bo'yicha eslatma oluvchilar: ustoz + shu ruxsatli yordamchilar (+ darsni o'tgan yordamchi). */
export async function recipients(groupId: string, perm: AssistantPermission, slotAssistantId?: string | null) {
  const g = await prisma.group.findUnique({
    where: { id: groupId },
    select: { teacherId: true, assistants: { select: { userId: true, user: { select: { teacherProfile: { select: { permissions: true } } } } } } },
  });
  if (!g) return [];
  const helpers = g.assistants.filter((a) => a.user.teacherProfile?.permissions.includes(perm)).map((a) => a.userId);
  return [...new Set([...(g.teacherId ? [g.teacherId] : []), ...helpers, ...(slotAssistantId ? [slotAssistantId] : [])])];
}

export async function runTeacherTasks(now = new Date()) {
  const { date } = tashkentMoment(now);
  const day = new Date(`${date}T00:00:00Z`);
  const [rows, holiday] = await Promise.all([
    prisma.scheduleSlot.findMany({ where: { ...slotsOnDay(date), group: { status: 'ACTIVE', startDate: { lte: day } } }, include: { moves: movesSelect, group: { select: { id: true, name: true } } } }),
    prisma.holiday.findUnique({ where: { date: day } }),
  ]);
  if (!holiday) {
    for (const s of finishedLessons(lessonsOn(rows, date), now)) {
      const dayTime = { gte: new Date(day.getTime() - 5 * 3600_000), lt: new Date(day.getTime() + 19 * 3600_000) };
      const [att, present, grades, hwMade, taskMade, hwCheck] = await Promise.all([
        prisma.attendance.count({ where: { groupId: s.groupId, date: day } }),
        prisma.attendance.count({ where: { groupId: s.groupId, date: day, status: { not: 'ABSENT' } } }),
        prisma.lessonGrade.count({ where: { groupId: s.groupId, date: day } }),
        prisma.homework.count({ where: { groupId: s.groupId, createdAt: dayTime } }),
        prisma.assignment.count({ where: { groupId: s.groupId, createdAt: dayTime } }),
        prisma.homework.count({ where: { groupId: s.groupId, date: day, results: { none: {} } } }),
      ]);
      // hamma kelmagan dars — baho va uy vazifasi so'ralmaydi
      const nobody = att > 0 && present === 0;
      const data = { screen: 'group' as const, id: s.groupId };
      if (!att)
        await notify(await recipients(s.groupId, 'ATTENDANCE', s.assistantId), {
          kind: 'TASK',
          title: uz.notify.taskAttendanceTitle(s.group.name),
          body: uz.notify.taskAttendanceBody(s.startTime),
          data,
          dedupeKey: `task:att:${s.id}:${date}`,
        });
      if (!grades && !nobody)
        await notify(await recipients(s.groupId, 'GRADES', s.assistantId), {
          kind: 'TASK',
          title: uz.notify.taskGradesTitle(s.group.name),
          body: uz.notify.taskGradesBody(s.startTime),
          data,
          dedupeKey: `task:grades:${s.id}:${date}`,
        });
      if (!hwMade && !taskMade && !nobody)
        await notify(await recipients(s.groupId, 'HOMEWORK', s.assistantId), {
          kind: 'TASK',
          title: uz.notify.taskHomeworkTitle(s.group.name),
          body: uz.notify.taskHomeworkBody(s.startTime),
          data,
          dedupeKey: `task:hw:${s.id}:${date}`,
        });
      if (hwCheck && !nobody)
        await notify(await recipients(s.groupId, 'HOMEWORK', s.assistantId), {
          kind: 'TASK',
          title: uz.notify.taskHwCheckTitle(s.group.name),
          body: uz.notify.taskHwCheckBody(s.startTime),
          data,
          dedupeKey: `task:hwcheck:${s.id}:${date}`,
        });
    }
  }

  // oy oxiri: 10:00 dan keyin (ertalab bezovta qilmaslik)
  const left = examReminderDay(date);
  if (left !== null && tashkentMoment(now).minute >= 600) {
    const exams = await prisma.monthlyExam.findMany({
      where: { month: currentMonth(), status: { in: ['NOT_CREATED', 'DRAFT'] }, group: { status: 'ACTIVE' } },
      select: { id: true, groupId: true, group: { select: { name: true } } },
    });
    for (const e of exams)
      await notify(await recipients(e.groupId, 'EXAMS'), {
        kind: 'TASK',
        title: uz.notify.taskExamTitle(e.group.name),
        body: uz.notify.taskExamBody(left),
        data: { screen: 'exam', id: e.id },
        dedupeKey: `task:exam:${e.id}:${date}`,
      });
  }

  // vazifa muddati: 24 soatdan kam qoldi, hali topshirilmagan
  const soon = await prisma.assignment.findMany({
    where: { dueAt: { gt: now, lte: new Date(now.getTime() + 24 * 3600_000) }, group: { status: 'ACTIVE' } },
    select: {
      id: true,
      title: true,
      dueAt: true,
      groupId: true,
      group: { select: { name: true, students: { where: studying, select: { studentId: true } } } },
      submissions: { select: { studentId: true } },
    },
  });
  for (const a of soon) {
    const done = new Set(a.submissions.map((x) => x.studentId));
    await notify(
      a.group.students.map((x) => x.studentId).filter((id) => !done.has(id)),
      {
        kind: 'HOMEWORK',
        title: uz.notify.dueSoonTitle(a.group.name),
        body: uz.notify.dueSoonBody(a.title, formatDateTimeTashkent(a.dueAt!)),
        data: { screen: 'group', id: a.groupId },
        dedupeKey: `due:${a.id}`,
      },
    );
  }
}
