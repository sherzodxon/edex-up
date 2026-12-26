import bcrypt from 'bcryptjs';
import { prisma } from '../src/index';

const hash = (p: string) => bcrypt.hash(p, 10);

async function main() {
  // Faqat lokal/dev uchun: hamma ma'lumot o'chiriladi.
  // Uzoqdagi bazada (Neon, Render) faqat SEED_REMOTE=1 bilan — tasodifan prod ma'lumotini o'chirmaslik uchun.
  const host = new URL(process.env.DATABASE_URL ?? 'postgres://localhost').hostname;
  if (!['localhost', '127.0.0.1', 'db'].includes(host) && process.env.SEED_REMOTE !== '1') {
    throw new Error(`Seed bazadagi HAMMA ma'lumotni o'chiradi (${host}). Rostdan kerak bo'lsa: SEED_REMOTE=1`);
  }
  await prisma.$transaction([
    prisma.auditLog.deleteMany(),
    prisma.aiReviewJob.deleteMany(),
    prisma.examResult.deleteMany(),
    prisma.projectSubmission.deleteMany(),
    prisma.examRetake.deleteMany(),
    prisma.examAttempt.deleteMany(),
    prisma.examCriterion.deleteMany(),
    prisma.examOption.deleteMany(),
    prisma.examQuestion.deleteMany(),
    prisma.monthlyExam.deleteMany(),
    prisma.bankQuestion.deleteMany(),
    prisma.criteriaTemplate.deleteMany(),
    prisma.questionLimitRule.deleteMany(),
    prisma.examSettings.deleteMany(),
    prisma.chat.deleteMany(),
    prisma.homework.deleteMany(),
    prisma.lessonGrade.deleteMany(),
    prisma.teacherAdjustment.deleteMany(),
    prisma.faceEvent.deleteMany(),
    prisma.faceEnrollment.deleteMany(),
    prisma.faceDevice.deleteMany(),
    prisma.shopOrder.deleteMany(),
    prisma.attendance.deleteMany(),
    prisma.coinTransaction.deleteMany(),
    prisma.coinRule.deleteMany(),
    prisma.shopItem.deleteMany(),
    prisma.excusedAbsence.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.charge.deleteMany(),
    prisma.expense.deleteMany(),
    prisma.teacherPayout.deleteMany(),
    prisma.testAttempt.deleteMany(),
    prisma.unit.deleteMany(),
    prisma.submission.deleteMany(),
    prisma.assignment.deleteMany(),
    prisma.lesson.deleteMany(),
    prisma.storedFile.deleteMany(),
    prisma.scheduleSlot.deleteMany(),
    prisma.groupStudent.deleteMany(),
    prisma.group.deleteMany(),
    prisma.course.deleteMany(),
    prisma.room.deleteMany(),
    prisma.session.deleteMany(),
    prisma.user.deleteMany(),
  ]);

  await prisma.user.create({
    data: { role: 'ADMIN', username: 'admin', firstName: 'Bosh', lastName: 'Admin', passwordHash: await hash('admin123'), adminProfile: { create: { position: 'DIRECTOR' } } },
  });

  const teacherHash = await hash('ustoz123');
  const [t1, t2] = await Promise.all([
    prisma.user.create({
      data: {
        role: 'TEACHER', username: 'ustoz1', firstName: 'Aziz', lastName: 'Karimov', passwordHash: teacherHash,
        teacherProfile: { create: { salaryPercent: 40 } },
      },
    }),
    prisma.user.create({
      data: {
        role: 'TEACHER', username: 'ustoz2', firstName: 'Malika', lastName: 'Rahimova', passwordHash: teacherHash,
        teacherProfile: { create: { salaryPercent: 35 } },
      },
    }),
  ]);

  const [prog, eng] = await Promise.all([
    prisma.course.create({ data: { name: 'Dasturlash', type: 'COMPUTER', examType: 'PROJECT', monthlyPrice: 800_000 } }),
    prisma.course.create({ data: { name: 'Ingliz tili', type: 'LANGUAGE', language: 'en', examType: 'TEST', monthlyPrice: 600_000 } }),
  ]);

  const [r1, r2] = await Promise.all([
    prisma.room.create({ data: { name: '101-xona', capacity: 12 } }),
    prisma.room.create({ data: { name: '102-xona', capacity: 10 } }),
  ]);

  const g1 = await prisma.group.create({
    data: {
      name: 'DS-1', courseId: prog.id, teacherId: t1.id, roomId: r1.id, monthlyPrice: prog.monthlyPrice,
      startDate: new Date('2026-09-01'),
      slots: { create: [1, 3, 5].map((weekday) => ({ weekday, startTime: '14:00', endTime: '16:00' })) },
    },
  });
  const g2 = await prisma.group.create({
    data: {
      name: 'EN-1', courseId: eng.id, teacherId: t2.id, roomId: r2.id, monthlyPrice: eng.monthlyPrice,
      startDate: new Date('2026-09-01'),
      slots: { create: [2, 4, 6].map((weekday) => ({ weekday, startTime: '10:00', endTime: '11:30' })) },
    },
  });

  const studentHash = await hash('oquvchi123');
  const names = [
    ['Jasur', 'Toshmatov'], ['Dilnoza', 'Yusupova'], ['Sardor', 'Aliyev'], ['Madina', 'Qodirova'], ['Bekzod', 'Ergashev'],
    ['Nilufar', 'Saidova'], ['Otabek', 'Xolmatov'], ['Zarina', 'Nazarova'], ['Shohruh', 'Rustamov'], ['Kamola', 'Abdullayeva'],
  ];
  for (const [i, [firstName, lastName]] of names.entries()) {
    await prisma.user.create({
      data: {
        role: 'STUDENT', phone: `+9989011122${String(i + 1).padStart(2, '0')}`, firstName, lastName, passwordHash: studentHash,
        studentProfile: { create: {} },
        studentGroups: { create: [{ groupId: i < 5 ? g1.id : g2.id, joinedAt: new Date('2026-09-01T00:00:00+05:00') }] },
      },
    });
  }

  // 2-bosqich: namuna kontent (videolar va fayllarsiz)
  await prisma.lesson.createMany({
    data: [
      { groupId: g1.id, title: 'HTML asoslari', body: "Teglar, atributlar va sahifa tuzilmasi.", position: 0 },
      { groupId: g1.id, title: 'CSS bilan bezash', position: 1 },
    ],
  });
  await prisma.assignment.create({
    data: { groupId: g1.id, title: 'Shaxsiy sahifa', description: "index.html va style.css ni zip qilib yuboring.", dueAt: new Date('2026-12-15T13:00:00Z') },
  });
  await prisma.unit.create({
    data: {
      groupId: g2.id,
      title: 'Greetings',
      topics: {
        create: [
          {
            title: 'Hello and goodbye',
            body: "Salomlashish va xayrlashish iboralari.",
            vocab: {
              create: [
                { word: 'hello', translation: 'salom', example: 'Hello, my name is Ali.' },
                { word: 'goodbye', translation: 'xayr' },
                { word: 'thank you', translation: 'rahmat' },
              ],
            },
            questions: {
              create: [
                { text: '"Salom" inglizchada?', options: ['Hello', 'Goodbye', 'Thanks'], correctIndex: 0 },
                { text: '"Xayr" inglizchada?', options: ['Please', 'Goodbye', 'Sorry'], correctIndex: 1 },
              ],
            },
          },
        ],
      },
    },
  });

  // 3-bosqich: namuna moliya — noyabr 2026 hisoblangan, bir qismi to'langan
  const members = await prisma.groupStudent.findMany({
    include: { student: true, group: { include: { teacher: { include: { teacherProfile: true } } } } },
  });
  await prisma.charge.createMany({
    data: members.map((m) => ({
      studentId: m.studentId, groupId: m.groupId, groupName: m.group.name, month: '2026-11', amount: m.group.monthlyPrice,
    })),
  });
  await prisma.payment.createMany({
    data: members.slice(0, 6).map((m, i) => ({
      studentId: m.studentId,
      studentName: `${m.student.firstName} ${m.student.lastName}`,
      groupId: m.groupId,
      groupName: m.group.name,
      teacherId: m.group.teacherId,
      teacherPercent: m.group.teacher?.teacherProfile?.salaryPercent ?? 0,
      amount: i === 5 ? m.group.monthlyPrice / 2 : m.group.monthlyPrice,
      method: 'CASH',
      paidAt: new Date(`2026-11-${String(3 + i).padStart(2, '0')}T06:00:00Z`),
    })),
  });
  await prisma.expense.create({ data: { category: 'RENT', amount: 3_000_000, note: 'Noyabr ijarasi', spentAt: new Date('2026-11-01T06:00:00Z') } });

  // 4-bosqich: coin qoidalari va do'kon
  await prisma.coinRule.createMany({
    data: [
      { name: 'Faol ishtirok', amount: 10 },
      { name: 'Uy vazifasi bajarildi', amount: 5 },
      { name: 'Darsga xalaqit', amount: -5 },
      { name: 'Darsga keldi', kind: 'ATTENDANCE_PRESENT', amount: 2 },
      { name: 'Kechikdi', kind: 'ATTENDANCE_LATE', amount: 1 },
    ],
  });
  await prisma.shopItem.createMany({
    data: [
      { name: 'EdEx ruchka', price: 30, stock: 50 },
      { name: 'EdEx daftar', price: 60, stock: 30 },
      { name: 'EdEx futbolka', price: 400, stock: 10 },
      { name: "Bepul qo'shimcha dars", description: 'Ustoz bilan 1 soat', price: 250 },
    ],
  });

  console.log('Seed tayyor.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
