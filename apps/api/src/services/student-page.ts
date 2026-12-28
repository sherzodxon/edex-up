/** Admin: bitta o'quvchi haqida hammasi bir sahifada. */
import { prisma } from '@edex/db';
import { addMonths, dateOf, todayTashkent, uz, type LeaveReason, type StudentActivity, type StudentOverview } from '@edex/shared';
import { notFound } from '../lib/http';
import { personSelect, studentSelect } from '../lib/selects';
import { freezeInclude, toFreezeRow } from './members';
import { coinBalance } from './coins';
import { studentBalance } from './finance';
import { riskScores } from './retention';
import { withPhoto } from './users';

const day = (d: Date) => d.toISOString().slice(0, 10);
const nameOf = (p: { firstName: string; lastName: string } | null) => (p ? `${p.firstName} ${p.lastName}` : null);

export async function studentOverview(studentId: string, viewerId: string): Promise<StudentOverview> {
  const [user, memberships, balance, coins, [risk], exams, foundation, leaves, freezes] = await Promise.all([
    prisma.user.findFirst({ where: { id: studentId, role: 'STUDENT' }, select: studentSelect }),
    prisma.groupStudent.findMany({
      where: { studentId },
      orderBy: { joinedAt: 'desc' },
      select: { joinedAt: true, leftAt: true, discountPercent: true, status: true, activatedAt: true, group: { select: { id: true, name: true, status: true, course: { select: { name: true } }, teacher: { select: personSelect } } } },
    }),
    studentBalance(studentId),
    coinBalance(prisma, studentId),
    riskScores(studentId),
    prisma.examResult.findMany({
      where: { studentId, exam: { status: 'FINISHED', group: { students: { some: { studentId } } } } },
      orderBy: { exam: { month: 'desc' } },
      select: { examId: true, finalPercent: true, absent: true, exam: { select: { month: true, group: { select: { name: true } } } } },
    }),
    prisma.foundationAttempt.findMany({
      where: { studentId, finished: true },
      orderBy: { number: 'desc' },
      distinct: ['examId'],
      select: { total: true, verdict: true, finishedAt: true, exam: { select: { group: { select: { name: true } } } } },
    }),
    prisma.studentLeave.findMany({ where: { studentId }, orderBy: { createdAt: 'desc' }, include: { actor: { select: personSelect } } }),
    prisma.freeze.findMany({ where: { studentId }, orderBy: { createdAt: 'desc' }, include: freezeInclude }),
  ]);
  if (!user) throw notFound();
  const student = withPhoto(user, viewerId);
  return {
    student: {
      ...student,
      phone: student.phone ?? '',
      createdAt: student.createdAt.toISOString(),
      studentProfile: student.studentProfile && { ...student.studentProfile, birthDate: student.studentProfile.birthDate?.toISOString() ?? null },
    },
    groups: memberships
      .sort((a, b) => Number(!!a.leftAt) - Number(!!b.leftAt))
      .map((m) => ({
        group: { id: m.group.id, name: m.group.name },
        course: m.group.course?.name ?? null,
        teacher: nameOf(m.group.teacher),
        joinedAt: m.joinedAt.toISOString(),
        leftAt: m.leftAt?.toISOString() ?? null,
        active: !m.leftAt && m.group.status !== 'FINISHED',
        status: m.group.status === 'FROZEN' ? 'FROZEN' : m.status,
        activatedAt: m.activatedAt && day(m.activatedAt),
        discountPercent: m.discountPercent,
      })),
    balance,
    coins,
    risk: risk ? { score: risk.score, reasons: risk.reasons } : null,
    exams: exams.map((e) => ({ examId: e.examId, month: e.exam.month, group: e.exam.group.name, percent: e.finalPercent, absent: e.absent })),
    foundation: foundation.map((f) => ({ group: f.exam.group?.name ?? uz.foundation.personal, total: f.total ?? 0, verdict: f.verdict, at: f.finishedAt?.toISOString() ?? null })),
    leaves: leaves.map((l) => ({ id: l.id, reason: l.reason as LeaveReason, note: l.note, group: l.groupName, fromCenter: l.fromCenter, at: l.createdAt.toISOString(), by: nameOf(l.actor) })),
    freezes: freezes.map(toFreezeRow),
  };
}

/** Bir oydagi davomat, baho va uy vazifalari. Uy vazifasi — faqat guruhda bo'lgan kunlari uchun. */
export async function studentActivity(studentId: string, month: string): Promise<StudentActivity> {
  const memberships = await prisma.groupStudent.findMany({
    where: { studentId },
    select: { groupId: true, joinedAt: true, leftAt: true, group: { select: { id: true, name: true } } },
  });
  // guruh bo'yicha so'ralsa (groupId, studentId, date) indeksi ishlaydi
  const groupId = { in: memberships.map((m) => m.groupId) };
  const date = { gte: new Date(`${month}-01`), lt: new Date(`${addMonths(month, 1)}-01`) };
  const [attendance, grades, homeworks] = await Promise.all([
    prisma.attendance.findMany({ where: { groupId, studentId, date }, select: { groupId: true, date: true, status: true } }),
    prisma.lessonGrade.findMany({ where: { groupId, studentId, date }, select: { groupId: true, date: true, score: true } }),
    prisma.homework.findMany({
      where: { groupId, AND: [{ date }, { date: { lte: new Date(todayTashkent()) } }] },
      orderBy: { createdAt: 'asc' },
      select: { id: true, groupId: true, date: true, title: true, results: { where: { studentId }, select: { percent: true } } },
    }),
  ]);
  const memberOf = new Map(memberships.map((m) => [m.groupId, m]));
  const days = new Map<string, StudentActivity[number]>();
  const at = (gid: string, d: Date) => {
    const key = `${day(d)} ${gid}`;
    let row = days.get(key);
    if (!row) days.set(key, (row = { date: day(d), group: memberOf.get(gid)!.group, attendance: null, score: null, homeworks: [] }));
    return row;
  };
  for (const a of attendance) at(a.groupId, a.date).attendance = a.status;
  for (const g of grades) at(g.groupId, g.date).score = g.score;
  for (const h of homeworks) {
    const m = memberOf.get(h.groupId)!;
    const percent = h.results[0]?.percent ?? null;
    const member = day(h.date) >= dateOf(m.joinedAt) && (!m.leftAt || day(h.date) <= dateOf(m.leftAt));
    if (member || percent !== null) at(h.groupId, h.date).homeworks.push({ id: h.id, title: h.title, percent });
  }
  return [...days.values()].sort((a, b) => b.date.localeCompare(a.date) || a.group.name.localeCompare(b.group.name));
}
