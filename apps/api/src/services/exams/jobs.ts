// Har daqiqalik ish: slotlar, holat o'tishlari, sweeper, AI navbati, eslatmalar. Takror ishlasa ham xavfsiz.
import { prisma } from '@edex/db';
import { currentMonth, formatDateTimeTashkent, uz } from '@edex/shared';
import { tashkentMoment } from '../face/rules';
import { notifyLater } from '../notify';
import { runAiWorker } from './ai-worker';
import { finishAbandonedFoundation, sendFoundationClosingNotices, sendFoundationRetakeNotices } from '../foundation';
import { finishAbandonedAttempts } from './attempts';
import { ensureMonthSlots, examRoster } from './core';
import { finalizeBlockers, finalizeExam } from './results';
import { daysLeftInMonth, SUBMIT_GRACE_MS } from './rules';
import { alertError } from '../../lib/alert';

export async function advanceStatuses(now = new Date()) {
  await prisma.monthlyExam.updateMany({ where: { status: 'SCHEDULED', startsAt: { lte: now } }, data: { status: 'ACTIVE' } });
  await finishAbandonedAttempts(now);
  await finishAbandonedFoundation(now);
  await prisma.monthlyExam.updateMany({
    where: { status: 'ACTIVE', endsAt: { lte: new Date(now.getTime() - SUBMIT_GRACE_MS) } },
    data: { status: 'GRADING' },
  });
  // Baholash tugagan (tasdiqlanmagan ish va ochiq qayta topshirish yo'q) — avtomatik yakunlash
  for (const e of await prisma.monthlyExam.findMany({ where: { status: 'GRADING', kind: { not: 'OFFLINE' } }, select: { id: true } })) {
    const b = await finalizeBlockers(e.id, now);
    if (!b.unapproved && !b.openRetakes) await finalizeExam(e.id, null).catch((err) => console.error('[exam finalize]', e.id, err));
  }
}

export async function sendExamReminders(now = new Date()) {
  const tomorrow = tashkentMoment(new Date(now.getTime() + 86_400_000)).date;
  const soon = await prisma.monthlyExam.findMany({
    where: { status: 'SCHEDULED', startsAt: { gte: new Date(`${tomorrow}T00:00:00+05:00`), lt: new Date(`${tomorrow}T23:59:59+05:00`) } },
    include: { group: { select: { name: true } } },
  });
  for (const e of soon) {
    const roster = await examRoster(e);
    notifyLater(
      roster.map((s) => s.id),
      {
        kind: 'EXAM',
        title: uz.exam.notifyTomorrowTitle(e.group.name),
        body: uz.exam.notifyScheduledBody(formatDateTimeTashkent(e.startsAt!)),
        data: { screen: 'exam', id: e.id },
        dedupeKey: `exam-tomorrow:${e.id}`,
      },
    );
  }
  if (daysLeftInMonth(now) <= 3) {
    const late = await prisma.monthlyExam.findMany({
      where: { month: currentMonth(), status: { in: ['NOT_CREATED', 'DRAFT'] }, group: { status: 'ACTIVE', teacherId: { not: null } } },
      include: { group: { select: { name: true, teacherId: true } } },
    });
    for (const e of late)
      notifyLater([e.group.teacherId!], {
        kind: 'EXAM',
        title: uz.exam.notifyDeadlineTitle(e.group.name),
        body: uz.exam.notifyDeadlineBody,
        data: { screen: 'exam', id: e.id },
        dedupeKey: `exam-deadline:${e.id}`,
      });
  }
}

let lastSlotsHour = -1;
export async function examTick(now = new Date()) {
  // Oy boshida (00:05 dan) va har soatda: yangi faol guruhlarga slot (idempotent)
  const hour = now.getUTCHours();
  if (hour !== lastSlotsHour) {
    lastSlotsHour = hour;
    await ensureMonthSlots(currentMonth());
  }
  await advanceStatuses(now);
  await sendExamReminders(now);
  await sendFoundationRetakeNotices(now);
  await sendFoundationClosingNotices(now);
  await runAiWorker();
}

export function startExamJobs() {
  if (process.env.EXAM_JOBS_DISABLED === '1') return;
  const run = () => examTick().catch((e) => alertError('exam jobs', e));
  setTimeout(run, 5_000).unref();
  setInterval(run, 60_000).unref();
}
