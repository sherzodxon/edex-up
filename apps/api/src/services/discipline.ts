/** Belgilanmagan darslar: guruhlar, jadval va kun faktlarini yig'ib, sof `pendingLessons`ga beradi. */
import { prisma, type Prisma } from '@edex/db';
import { addDays, dateOf, pendingLessons, type DayFacts, type DisciplineGroup } from '@edex/shared';
import { tashkentMoment } from './face/rules';
import { movesSelect } from '../lib/selects';
import { groupOffDays } from './members';

const iso = (d: Date) => d.toISOString().slice(0, 10);
/** Tashkent kuni → UTC vaqt oralig'i (createdAt kabi vaqt ustunlari uchun) */
const TZ_MS = 5 * 3600_000;
const dayStart = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) - TZ_MS);

export async function lessonsPending(where: Prisma.GroupWhereInput, from: string, to: string, now = new Date(), all = false) {
  const groups = await prisma.group.findMany({
    where: { ...where, status: 'ACTIVE' },
    select: {
      id: true,
      name: true,
      teacherId: true,
      startDate: true,
      importedFrom: true,
      endDate: true,
      slots: { select: { weekday: true, startTime: true, endTime: true, moves: movesSelect } },
      students: { select: { joinedAt: true, leftAt: true } },
    },
  });
  if (!groups.length) return [];
  const ids = groups.map((g) => g.id);
  const dateRange = { gte: new Date(`${from}T00:00:00Z`), lte: new Date(`${to}T00:00:00Z`) };
  // vazifa keyingi darsgacha berilishi mumkin — oxirgi darslar uchun bir hafta oldinga ham qaraladi
  const ahead = addDays(to, 7);
  const timeRange = { gte: dayStart(from), lt: dayStart(addDays(ahead, 1)) };

  const [frozen, holidays, att, grades, hwMade, tasksMade, hwCheck, hwChecked] = await Promise.all([
    groupOffDays(ids, from, to),
    prisma.holiday.findMany({ where: { date: { ...dateRange, lte: new Date(`${ahead}T00:00:00Z`) } }, select: { date: true } }),
    prisma.attendance.groupBy({ by: ['groupId', 'date', 'status'], where: { groupId: { in: ids }, date: dateRange }, _count: true }),
    prisma.lessonGrade.groupBy({ by: ['groupId', 'date'], where: { groupId: { in: ids }, date: dateRange }, _count: true }),
    prisma.homework.findMany({ where: { groupId: { in: ids }, createdAt: timeRange }, select: { groupId: true, createdAt: true } }),
    prisma.assignment.findMany({ where: { groupId: { in: ids }, createdAt: timeRange }, select: { groupId: true, createdAt: true } }),
    prisma.homework.findMany({ where: { groupId: { in: ids }, date: dateRange }, select: { id: true, groupId: true, date: true } }),
    // `_count` butun natijalar jadvalini sanab chiqadi, bu yerda faqat bor-yo'qligi kerak
    prisma.homework.findMany({ where: { groupId: { in: ids }, date: dateRange, results: { some: {} } }, select: { id: true } }),
  ]);

  const facts = new Map<string, DayFacts>();
  const get = (k: string) => {
    let f = facts.get(k);
    if (!f) facts.set(k, (f = { attendance: { total: 0, present: 0 }, grades: 0, homeworkGiven: false, homeworkCheck: { total: 0, withResults: 0 } }));
    return f;
  };
  for (const a of att) {
    const f = get(`${a.groupId}|${iso(a.date)}`);
    f.attendance.total += a._count;
    if (a.status !== 'ABSENT') f.attendance.present += a._count;
  }
  for (const g of grades) get(`${g.groupId}|${iso(g.date)}`).grades += g._count;
  for (const h of [...hwMade, ...tasksMade]) get(`${h.groupId}|${dateOf(h.createdAt)}`).homeworkGiven = true;
  const checked = new Set(hwChecked.map((h) => h.id));
  for (const h of hwCheck) {
    const f = get(`${h.groupId}|${iso(h.date)}`);
    f.homeworkCheck.total += 1;
    if (checked.has(h.id)) f.homeworkCheck.withResults += 1;
  }

  const t = tashkentMoment(now);
  const input: DisciplineGroup[] = groups.map((g) => ({
    id: g.id,
    name: g.name,
    teacherId: g.teacherId,
    startDate: iso(g.importedFrom ?? g.startDate),
    endDate: g.endDate ? iso(g.endDate) : null,
    slots: g.slots,
    frozen: frozen.get(g.id),
    members: g.students.map((s) => ({ joinedAt: dateOf(s.joinedAt), leftAt: s.leftAt ? dateOf(s.leftAt) : null })),
  }));
  return pendingLessons({ groups: input, from, to, now: { date: t.date, minute: t.minute }, holidays: new Set(holidays.map((h) => iso(h.date))), facts, all });
}
