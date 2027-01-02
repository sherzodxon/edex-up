import { z } from 'zod';
import {
  COURSE_LANGUAGES,
  COURSE_TYPES,
  EXAM_TYPES,
  EXPENSE_CATEGORIES,
  ADMIN_PERMISSIONS,
  ADMIN_POSITIONS,
  ASSISTANT_PERMISSIONS,
  ASSIGNMENT_CHECKS,
  GROUP_STATUSES,
  MEMBER_STATUSES,
  SUBMISSION_FORMATS,
  PAYMENT_METHODS,
  STUDENT_STATUSES,
  ATTENDANCE_STATUSES,
  COIN_RULE_KINDS,
  COIN_TX_KINDS,
  SHOP_ORDER_STATUSES,
  NOTIFICATION_KINDS,
  EXAM_KINDS,
  FINISH_REASONS,
  CONTACT_RESULTS,
  LEAD_LOST_REASONS,
  LEAD_EVENT_KINDS,
  LEAD_SOURCES,
  LEAVE_REASONS,
  STAT_PEOPLE_KINDS,
} from './enums';
import { uz } from './messages/uz';
import { addDays } from './utils/discipline';
import { todayTashkent } from './utils/format';
import { FOUNDATION_TRACKS } from './utils/foundation';
import { periodDays, presetPeriod, type Period } from './utils/period';
import { normalizePhone } from './utils/phone';

const e = uz.errors;

// Yo'q maydon uchun barcha sxemalarda bitta o'zbekcha matn (maydon o'z xatosini bersa — o'shasi ustun).
z.config({ customError: (iss) => (iss.input === undefined ? e.required : undefined) });

/** Maydon yo'q bo'lsa — "majburiy", boshqa tur kelsa — `other` (yoki zod standart matni). */
const typeError = (other?: string) => (iss: { input?: unknown }) => (iss.input === undefined ? e.required : other);

/**
 * Tahrirlash (PATCH) sxemasi: barcha maydonlar ixtiyoriy va DEFAULT'SIZ.
 * zod 4'da `.partial()` default qiymatlarni qo'yadi — yuborilmagan maydon (masalan isActive) qayta yozilib ketadi.
 */
export function patchOf<T extends z.ZodRawShape>(schema: z.ZodObject<T>) {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([k, v]) => [k, ((v instanceof z.ZodDefault ? v.unwrap() : v) as z.ZodType).optional()]),
  );
  return z.object(shape) as unknown as z.ZodObject<{ [K in keyof T]: z.ZodOptional<T[K] extends z.ZodDefault<infer I> ? I : T[K]> }>;
}

const text = z.string({ error: typeError() }).trim().min(1, e.required);
const optText = z.string().trim().nullish();
const id = z.string({ error: typeError() }).min(1, e.required);

export const phoneSchema = z.string({ error: typeError() }).transform((v, ctx) => {
  const p = normalizePhone(v);
  if (!p) {
    ctx.addIssue({ code: 'custom', message: e.invalidPhone });
    return z.NEVER;
  }
  return p;
});
const optPhone = z.union([z.null(), phoneSchema]).optional();

export const usernameSchema = z
  .string({ error: typeError() })
  .trim()
  .toLowerCase()
  .regex(/^(?=.*[a-z])[a-z0-9_.]{3,32}$/, e.invalidUsername);

export const passwordSchema = z.string().min(6, e.passwordMin);
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, e.invalidDate);
const timeString = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, e.invalidTime);
const int = z.number({ error: typeError(e.integer) }).int(e.integer);
const percent = int.min(0, e.percentRange).max(100, e.percentRange);
const money = int.min(0, e.minZero);

// --- Auth ---
export const loginSchema = z.object({
  login: text,
  password: z.string().min(1, e.required),
  deviceName: z.string().max(100).optional(),
});

// --- Pagination / ro'yxat ---
export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(20),
  q: z.string().trim().optional(),
});

export const studentListQuerySchema = listQuerySchema.extend({
  groupId: z.string().optional(),
  status: z.enum(STUDENT_STATUSES).optional(),
  /** guruhdagi holati (faollashtirilmagan / muzlatilgan) */
  member: z.enum(MEMBER_STATUSES).optional(),
});

export const groupListQuerySchema = listQuerySchema.extend({
  courseId: z.string().optional(),
  teacherId: z.string().optional(),
  status: z.enum(GROUP_STATUSES).optional(),
});

export const scheduleQuerySchema = z.object({
  roomId: z.string().optional(),
  teacherId: z.string().optional(),
  groupId: z.string().optional(),
});

// --- O'quvchi ---
const studentBase = z.object({
  firstName: text,
  lastName: text,
  phone: phoneSchema,
  birthDate: dateString.nullish(),
  parentName: optText,
  parentPhone: optPhone,
  note: optText,
  status: z.enum(STUDENT_STATUSES).default('ACTIVE'),
});
/** Ketish va muzlatish faqat sabab bilan (`studentLeaveSchema`, `memberFreezeSchema`) — yangi o'quvchi doim ACTIVE */
export const studentCreateSchema = studentBase.extend({ status: z.literal('ACTIVE').default('ACTIVE'), password: passwordSchema.optional() });
export const studentUpdateSchema = patchOf(studentBase).extend({ isActive: z.boolean().optional() });

const longNote = z.string().trim().max(2000);
/** groupId — faqat shu guruhdan; fromCenter — hamma guruhdan va holati «Ketgan»; toLead — lidlar doskasiga ham qaytariladi */
export const studentLeaveSchema = z
  .object({ groupId: id.nullish(), fromCenter: z.boolean(), toLead: z.boolean().default(false), reason: z.enum(LEAVE_REASONS), note: longNote.nullish() })
  .refine((v) => v.fromCenter || !!v.groupId, { message: e.required, path: ['groupId'] })
  .refine((v) => !(v.fromCenter && v.reason === 'TRANSFER'), { message: e.validation, path: ['reason'] })
  .refine((v) => v.reason !== 'OTHER' || !!v.note, { message: e.required, path: ['note'] });
export const studentContactSchema = z
  .object({ result: z.enum(CONTACT_RESULTS), note: longNote.nullish(), promiseDate: dateString.nullish() })
  .refine((v) => v.result !== 'TALKED' || !!v.note, { message: e.required, path: ['note'] })
  .refine((v) => v.result !== 'PROMISED' || !!v.promiseDate, { message: e.required, path: ['promiseDate'] })
  .refine((v) => !v.promiseDate || v.promiseDate >= todayTashkent(), { message: uz.retention.promisePast, path: ['promiseDate'] });
export const leftReportQuerySchema = z.object({ months: z.coerce.number().int().min(1).max(12).default(3) });

// --- Xodimlar vazifalari ---
const staffTaskBase = z.object({ title: text.pipe(z.string().max(200)), note: longNote.nullish(), dueDate: dateString });
export const staffTaskCreateSchema = staffTaskBase
  .extend({ assigneeIds: z.array(id).min(1, uz.staffTasks.pickSomeone).max(100) })
  .refine((v) => v.dueDate >= todayTashkent(), { message: uz.staffTasks.pastDue, path: ['dueDate'] });
export const staffTaskUpdateSchema = patchOf(staffTaskBase);
export const staffTaskDoneSchema = z.object({ done: z.boolean() });
export const staffTaskListSchema = z.object({ done: z.stringbool().default(false) });

// --- Lidlar ---
const leadBase = z.object({
  firstName: text.pipe(z.string().max(60)),
  lastName: z.string().trim().max(60).nullish().transform((v) => v ?? ''),
  phone: phoneSchema,
  parentName: z.string().trim().max(120).nullish(),
  parentPhone: optPhone,
  birthDate: dateString.nullish(),
  courseId: id.nullish(),
  source: z.enum(LEAD_SOURCES).nullish(),
  school: z.string().trim().max(120).nullish(),
  district: z.string().trim().max(120).nullish(),
  availability: z.string().trim().max(200).nullish(),
});
const leadNote = z.string().trim().max(2000);
export const leadCreateSchema = leadBase.extend({ stageId: id.optional(), note: leadNote.nullish() });
/** lastName yuborilmasa o'zgarmaydi (transform bo'sh satrga aylantirib yubormasin) */
export const leadUpdateSchema = patchOf(leadBase).extend({
  lastName: z.string().trim().max(60).nullable().transform((v) => v ?? '').optional(),
  assigneeId: id.nullable().optional(),
});
/** beforeId — shu lid ustiga qo'yiladi; null — ustun oxiriga */
export const leadMoveSchema = z.object({ stageId: id, beforeId: id.nullable() });
export const leadNoteSchema = z.object({ text: leadNote.min(1, e.required) });
/** null — yozilganini bekor qilish */
export const leadTrialSchema = z.object({ trial: z.object({ groupId: id, date: dateString }).nullable() });
export const leadLoseSchema = z
  .object({ reason: z.enum(LEAD_LOST_REASONS), note: leadNote.nullish() })
  .refine((v) => v.reason !== 'OTHER' || !!v.note, { message: e.required, path: ['note'] });
/** studentId — shu raqamli mavjud o'quvchi (yangi akkaunt ochilmaydi) */
export const leadConvertSchema = z.object({
  groupId: id,
  joinedAt: dateString.optional(),
  studentId: id.optional(),
  firstName: text,
  /** lidda familiya ixtiyoriy — guruhga qo'shishni to'smasin */
  lastName: z.string().trim().default(''),
  phone: phoneSchema,
});
/** To'liq almashtirish: tartib — ro'yxatdagidek, ro'yxatda yo'q ustun o'chiriladi */
export const leadStagesSchema = z.object({
  stages: z.array(z.object({ id: id.optional(), name: text.pipe(z.string().max(40)) })).min(1).max(12),
});
/** Ochiq ariza sahifasi (tokensiz) */
export const leadApplySchema = z.object({
  firstName: text.pipe(z.string().max(60)),
  lastName: z.string().trim().max(60).nullish().transform((v) => v ?? ''),
  phone: phoneSchema,
  courseId: id.nullish(),
  availability: z.string().trim().max(200).nullish(),
  comment: z.string().trim().max(500).nullish(),
  /** havoladagi manba; noma'lum bo'lsa — SITE */
  source: z.enum(LEAD_SOURCES).catch('SITE'),
  /** tuzoq maydon: odam ko'rmaydi, bot to'ldiradi */
  website: z.string().max(200).nullish(),
});
export const leadFormSchema = z.object({ enabled: z.boolean() });
export const LEAD_REPORT_MONTHS = [1, 3, 6, 12] as const;
export const leadReportQuerySchema = z.object({ months: z.coerce.number().refine((v) => (LEAD_REPORT_MONTHS as readonly number[]).includes(v)).default(3) });
export const leadClosedQuerySchema = listQuerySchema.extend({ status: z.enum(['WON', 'LOST']) });

// --- Dashboard ---
const PERIOD_MAX_DAYS = 366;
/** Davr berilmasa — shu oy boshidan bugungacha */
const periodQuery = z.object({ from: dateString.optional(), to: dateString.optional() });
const toPeriod = <T extends { from?: string; to?: string }>({ from, to, ...rest }: T) => ({ ...rest, period: from && to ? { from, to } : presetPeriod('MONTH', todayTashkent()) });
const periodOk = ({ period }: { period: Period }) => {
  const days = periodDays(period);
  return days >= 1 && days <= PERIOD_MAX_DAYS;
};
export const statsQuerySchema = periodQuery.transform(toPeriod).refine(periodOk, e.invalidDate);
export const statPeopleQuerySchema = periodQuery.extend({ kind: z.enum(STAT_PEOPLE_KINDS) }).transform(toPeriod).refine(periodOk, e.invalidDate);

// --- Ustoz ---
const teacherBase = z.object({
  firstName: text,
  lastName: text,
  username: usernameSchema,
  salaryPercent: percent,
  note: optText,
  /** yordamchi ustoz va uning ruxsatlari */
  isAssistant: z.boolean().default(false),
  permissions: z.array(z.enum(ASSISTANT_PERMISSIONS)).max(ASSISTANT_PERMISSIONS.length).default([]),
});
export const teacherCreateSchema = teacherBase.extend({ password: passwordSchema.optional() });
export const teacherUpdateSchema = patchOf(teacherBase).extend({ isActive: z.boolean().optional() });

// --- Admin panel xodimlari ---
const staffBase = z.object({
  firstName: text,
  lastName: text,
  username: usernameSchema,
  position: z.enum(ADMIN_POSITIONS),
  permissions: z.array(z.enum(ADMIN_PERMISSIONS)).max(ADMIN_PERMISSIONS.length).default([]),
});
export const staffCreateSchema = staffBase.extend({ password: passwordSchema.optional() });
export const staffUpdateSchema = patchOf(staffBase).extend({ isActive: z.boolean().optional() });

/** Login varaqasi: tanlanganlarga yangi parol (bir so'rovda ≤100) */
export const passwordSheetSchema = z.object({ userIds: z.array(z.string().min(1)).min(1).max(100).transform((ids) => [...new Set(ids)]) });

// --- Kurs ---
export const courseCreateSchema = z.object({
  name: text,
  type: z.enum(COURSE_TYPES),
  examType: z.enum(EXAM_TYPES),
  monthlyPrice: money,
  language: z.enum(COURSE_LANGUAGES).nullish(),
  isFoundation: z.boolean().default(false),
  /** guruhiga faqat Foundation'dan shu yo'nalishga o'tganlar qo'shiladi */
  foundationTrack: z.enum(FOUNDATION_TRACKS).nullish(),
  isActive: z.boolean().default(true),
});
export const courseUpdateSchema = patchOf(courseCreateSchema);

// --- Xona ---
export const roomCreateSchema = z.object({ name: text, capacity: int.min(1, e.minOne) });
export const roomUpdateSchema = patchOf(roomCreateSchema);

// --- Guruh ---
export const groupCreateSchema = z.object({
  name: text,
  courseId: id,
  teacherId: id,
  roomId: z.string().min(1).nullish(),
  monthlyPrice: money.optional(),
  startDate: dateString,
  endDate: dateString.nullish(),
  /** FROZEN — faqat sabab bilan (`freezeSchema`) */
  status: z.enum(['ACTIVE', 'FINISHED']).default('ACTIVE'),
  /** yordamchi ustozlar (to'liq almashtiriladi) */
  assistantIds: z.array(id).max(10).optional(),
});
export const groupUpdateSchema = patchOf(groupCreateSchema);

export const groupStudentAddSchema = z.object({
  studentId: id,
  discountPercent: percent.default(0),
  /** Guruhga qo'shilgan sana (Tashkent). Bo'sh — bugun. Birinchi oy shu kundan darslar bo'yicha hisoblanadi. */
  joinedAt: dateString.optional(),
});

/** Ishlab turgan guruh: bitta o'quvchi. Qarz va avans — tizimga o'tgan kundagi holat. */
export const groupImportEntrySchema = z
  .object({
    row: int.min(1),
    firstName: text.pipe(z.string().max(100)),
    lastName: z.string().trim().max(100).default(''),
    phone: phoneSchema,
    parentPhone: optPhone,
    /** bo'sh — guruh boshlangan kun */
    joinedAt: dateString.refine((v) => v <= todayTashkent(), { message: uz.groupImport.errors.futureJoin }).nullish(),
    discountPercent: percent.default(0),
    debt: money.max(1_000_000_000).default(0),
    prepaid: money.max(1_000_000_000).default(0),
    coins: int.min(0, e.minZero).max(1_000_000).default(0),
  })
  .refine((v) => !(v.debt && v.prepaid), { message: uz.groupImport.errors.both, path: ['debt'] });
export type GroupImportEntry = z.output<typeof groupImportEntrySchema>;
export const groupImportSchema = z.object({ date: dateString, rows: z.array(groupImportEntrySchema).min(1).max(100) });

const pastDate = dateString.refine((v) => v <= todayTashkent(), { message: uz.freeze.errors.future });
const freezeReason = text.pipe(z.string().max(500));
/** Guruhni yoki o'quvchini muzlatish: sabab majburiy, sana — birinchi o'tilmaydigan kun */
export const freezeSchema = z.object({ date: pastDate, reason: freezeReason });
export const unfreezeSchema = z.object({ date: pastDate });
export const memberFreezeSchema = freezeSchema.extend({ studentId: id });
/** Yangi o'quvchi oldindan (ko'pi bilan 60 kun) faollashtirilishi mumkin */
export const memberActivateSchema = z.object({
  studentIds: z.array(id).min(1).max(100),
  date: dateString.refine((v) => v <= addDays(todayTashkent(), 60), { message: e.invalidDate }),
});

/** O'quvchining guruhdagi imtiyozi: chegirma (100 — to'lovdan ozod) va shu o'quvchi uchun ustoz ulushi (null — umumiy foiz). */
export const groupStudentTermsSchema = z.object({
  discountPercent: percent,
  teacherPercent: percent.nullable(),
});

// --- Dars jadvali ---
export const scheduleSlotCreateSchema = z
  .object({
    groupId: id,
    weekday: int.min(1).max(7),
    startTime: timeString,
    endTime: timeString,
    roomId: z.string().min(1).nullish(),
    /** darsni yordamchi ustoz o'tadi */
    assistantId: z.string().min(1).nullish(),
  })
  .refine((v) => v.startTime < v.endTime, { message: e.timeOrder, path: ['endTime'] });

/** Doimiy darslar vaqti va xonasini o'zgartirish (bitta guruhning bir nechta kuni birga). Kuni o'zgarmaydi: o'tgan darslar va to'lov hisobi shunga bog'liq. */
export const scheduleSlotsUpdateSchema = z
  .object({ ids: z.array(id).min(1).max(14), startTime: timeString, endTime: timeString, roomId: z.string().min(1).nullish() })
  .refine((v) => v.startTime < v.endTime, { message: e.timeOrder, path: ['endTime'] });

/** Bitta darsni vaqtincha boshqa kun yoki vaqtga ko'chirish (haftalik jadval o'zgarmaydi). */
export const lessonMoveSchema = z
  .object({
    slotId: id,
    fromDate: dateString,
    toDate: dateString,
    startTime: timeString,
    endTime: timeString,
    roomId: z.string().min(1).nullish(),
    reason: z.string().trim().max(200).default(''),
  })
  .refine((v) => v.startTime < v.endTime, { message: e.timeOrder, path: ['endTime'] });
export type LessonMoveInput = z.infer<typeof lessonMoveSchema>;

// --- LMS ---
const position = int.min(0, e.minZero).optional();
const isoDateTime = z.string().datetime({ offset: true, message: e.invalidDate });


const httpUrl = z.string().trim().url(e.invalidUrl).max(1000).refine((u) => /^https?:\/\//i.test(u), e.invalidUrl);
const assignmentBase = z.object({
  title: text,
  /** vazifa mazmuni — har doim yoziladi (keyingi darsda tekshirilsa ham) */
  description: optText,
  dueAt: isoDateTime.nullish(),
  /** muddatdan keyin ham qabul qilinsinmi («Kechikdi» belgisi bilan) */
  acceptLate: z.boolean().default(true),
  maxSizeMb: int.min(1, e.minOne).max(100).default(10),
  checkMode: z.enum(ASSIGNMENT_CHECKS).default('MANUAL'),
  formats: z.array(z.enum(SUBMISSION_FORMATS)).max(SUBMISSION_FORMATS.length).default(['ZIP']),
  maxAttempts: int.min(1, e.minOne).max(10).default(2),
  /** IN_CLASS: tekshiriladigan dars kuni; bo'sh — keyingi dars (jadvaldan) */
  checkDate: dateString.nullish(),
  /** AI usulida mezonlar (to'liq almashtiriladi) */
  criteria: z
    .array(z.object({ name: text.pipe(z.string().max(120)), description: z.string().trim().max(500).nullish(), maxPoints: int.min(1, e.minOne).max(100) }))
    .max(20)
    .optional(),
  /** FLAG: to'g'ri javob (faqat xeshi saqlanadi); null — o'chirish, yo'q — o'zgarmaydi */
  flag: z.string().trim().min(3).max(200).nullish(),
  /** zip/GitHub'da bo'lishi shart fayllar */
  requiredFiles: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
  /** ustoz materiallari: Figma maket, namuna sayt (to'liq almashtiriladi; rasmlar — alohida yuklanadi) */
  links: z.array(z.object({ url: httpUrl, title: z.string().trim().max(120).nullish() })).max(10).optional(),
});
/** Platformada tekshirilsa — kamida bitta format */
const needsFormat = (v: { checkMode?: string; formats?: string[] }) => v.checkMode === 'IN_CLASS' || v.formats === undefined || v.formats.length > 0;
/** AI usulida kamida bitta mezon */
const needsCriteria = (v: { checkMode?: string; criteria?: unknown[] }) => v.checkMode !== 'AI' || v.criteria === undefined || v.criteria.length > 0;
export const assignmentCreateSchema = assignmentBase
  .refine(needsFormat, { message: e.required, path: ['formats'] })
  .refine((v) => v.checkMode !== 'AI' || (v.criteria?.length ?? 0) > 0, { message: e.required, path: ['criteria'] });
export const assignmentUpdateSchema = patchOf(assignmentBase)
  .refine(needsFormat, { message: e.required, path: ['formats'] })
  .refine(needsCriteria, { message: e.required, path: ['criteria'] });

/** O'quvchi: havola / GitHub / matn (zip va rasm — fayl so'rovlari bilan) */
export const submissionPartsSchema = z.object({
  url: httpUrl.nullish(),
  githubUrl: httpUrl.refine((u) => /^https:\/\/(www\.)?github\.com\/[\w.-]+\/[\w.-]+/i.test(u), e.invalidUrl).nullish(),
  text: z.string().trim().max(20_000).nullish(),
  flag: z.string().trim().min(1).max(200).optional(),
});

export const gradeSchema = z.object({
  grade: percent.nullish(),
  feedback: optText,
});

export const unitCreateSchema = z.object({ title: text, position });
export const unitUpdateSchema = patchOf(unitCreateSchema);

export const topicCreateSchema = z.object({ title: text, body: optText, position });
export const topicUpdateSchema = patchOf(topicCreateSchema);

export const vocabCreateSchema = z.object({ word: text, translation: text, example: optText });
export const vocabUpdateSchema = patchOf(vocabCreateSchema);
export const vocabReviewSchema = z.object({ known: z.boolean() });
export const vocabImportSchema = z.object({ items: z.array(vocabCreateSchema).min(1, e.required).max(300) });
/** Lug'atdan test: `replace` — mavzudagi eski savollar o'chiriladi */
export const vocabTestSchema = z.object({ max: int.min(1, e.minOne).max(100), replace: z.boolean().default(false) });
export const unitCopySchema = z.object({ fromGroupId: id, unitIds: z.array(id).min(1, e.required).max(100).transform((x) => [...new Set(x)]) });

export const questionCreateSchema = z
  .object({
    text,
    options: z.array(z.string().trim().min(1)).min(2, e.optionsCount).max(6, e.optionsCount),
    correctIndex: int.min(0),
  })
  .refine((q) => q.correctIndex < q.options.length, { message: e.correctIndex, path: ['correctIndex'] });

/** Forma: variantlar textarea'da, to'g'ri javob 1 dan boshlanadi → API formati */
export const questionFormSchema = z
  .object({ text, optionsText: text, correct: int.min(1, e.minOne) })
  .transform((v) => ({
    text: v.text,
    options: v.optionsText.split('\n').map((o) => o.trim()).filter(Boolean),
    correctIndex: v.correct - 1,
  }))
  .pipe(questionCreateSchema);

export const attemptSchema = z.object({ answers: z.record(z.string(), int.min(0)) });

// --- Moliya ---
const monthString = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, e.invalidMonth);
const amount = int.min(1, e.minOne).max(1_000_000_000);

/** Hafta jadvali: shu sana kirgan hafta (bo'sh — joriy hafta) */
export const weekQuerySchema = z.object({ date: dateString.optional() });

/** Umumiy qidiruv matni */
export const searchQuerySchema = z.object({ q: z.string().trim().min(2).max(80) });
export const monthQuerySchema = z.object({ month: monthString.optional() });
export const leadHistoryQuerySchema = listQuerySchema.extend({ kind: z.enum(LEAD_EVENT_KINDS).optional(), month: monthString.optional() });
export const monthParamSchema = z.object({ month: monthString });
/** To'liq almashtiriladi: yuborilmagan yoki bo'sh maydon — reja yo'q. Int ustuniga sig'adigan chegara */
export const monthPlanSchema = z.object({
  income: int.min(1, e.minOne).max(2_000_000_000, e.tooBig).nullish().transform((v) => v ?? null),
  newStudents: int.min(1, e.minOne).max(100_000, e.tooBig).nullish().transform((v) => v ?? null),
});

export const paymentListQuerySchema = listQuerySchema.extend({
  month: monthString.optional(),
  method: z.enum(PAYMENT_METHODS).optional(),
  groupId: z.string().optional(),
  studentId: z.string().optional(),
});

export const paymentCreateSchema = z.object({
  studentId: id,
  groupId: id,
  amount,
  method: z.enum(PAYMENT_METHODS).default('CASH'),
  paidAt: isoDateTime.optional(),
  note: optText,
});

export const voidSchema = z.object({ reason: text });

export const chargeListQuerySchema = listQuerySchema.extend({ month: monthString.optional(), groupId: z.string().optional() });
export const generateChargesSchema = z.object({ month: monthString, groupId: z.string().optional() });
export const monthlySumsSchema = z.object({
  month: monthString,
  reason: text.pipe(z.string().max(500)),
  items: z.array(z.object({ studentId: id, amount: money })).min(1).max(200),
});
export const chargeCreateSchema = z.object({ studentId: id, groupId: id, month: monthString, amount, note: optText });

export const expenseListQuerySchema = listQuerySchema.extend({
  month: monthString.optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
});
export const expenseCreateSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  amount,
  method: z.enum(PAYMENT_METHODS).default('CASH'),
  spentAt: isoDateTime.optional(),
  note: optText,
});

export const excusedCreateSchema = z.object({ studentId: id, groupId: id, date: dateString, reason: text });

export const payoutCreateSchema = z.object({ teacherId: id, month: monthString, amount, method: z.enum(PAYMENT_METHODS).default('CASH'), note: optText });

export const cashDaySchema = z.object({ date: dateString.optional() });
export const cashMoveSchema = z.object({ kind: z.enum(['IN', 'OUT']), amount, note: text.pipe(z.string().max(300)) });
/** expected — xodim ko'rgan hisobdagi summa: shu orada o'zgargan bo'lsa server rad etadi */
export const cashCountSchema = z.object({ counted: money.max(1_000_000_000, e.tooBig), expected: int, note: optText });

// --- Davomat va coin ---
export const attendanceQuerySchema = z.object({ date: dateString });
export const attendanceMonthQuerySchema = z.object({ month: monthString });
export const attendanceSaveSchema = z.object({
  date: dateString,
  records: z.array(z.object({ studentId: id, /** null — belgini olib tashlash */ status: z.enum(ATTENDANCE_STATUSES).nullable() })).min(1),
});

const coins = int.min(-100_000).max(100_000).refine((v) => v !== 0, e.nonZero);
export const coinRuleCreateSchema = z.object({
  name: text,
  kind: z.enum(COIN_RULE_KINDS).default('MANUAL'),
  amount: coins,
  /** chegara: foiz (imtihon, uy vazifasi), baho (GRADE) yoki oy kuni (PAYMENT_ON_TIME) */
  minPercent: percent.nullish(),
  isActive: z.boolean().default(true),
});
export const coinRuleUpdateSchema = patchOf(coinRuleCreateSchema);

/** Ustoz: qoida bo'yicha bir yoki bir nechta o'quvchiga */
export const coinAwardSchema = z.object({ ruleId: id, studentIds: z.array(id).min(1).max(100) });
/** Admin: istalgan summa */
export const coinAdjustSchema = z.object({ studentId: id, amount: coins, reason: text });
export const coinTxQuerySchema = listQuerySchema.extend({
  studentId: z.string().optional(),
  month: monthString.optional(),
  groupId: z.string().optional(),
  kind: z.enum(COIN_TX_KINDS).optional(),
  sign: z.enum(['plus', 'minus']).optional(),
});
const blockDay = int.min(1).max(31).nullable();
/** null — cheklov yo'q; son — oyning shu kunidan */
export const coinSettingsSchema = z.object({ coinBlockDay: blockDay, shopBlockDay: blockDay, teacherCoins: z.boolean() });

export const shopItemCreateSchema = z.object({
  name: text,
  description: optText,
  price: int.min(1, e.minOne).max(1_000_000),
  stock: int.min(0, e.minZero).nullish(),
  isActive: z.boolean().default(true),
});
export const shopItemUpdateSchema = patchOf(shopItemCreateSchema);
export const shopOrderCreateSchema = z.object({ itemId: id });
export const shopOrderQuerySchema = listQuerySchema.extend({ status: z.enum(SHOP_ORDER_STATUSES).optional() });

// --- Ustoz ilovasi ---
export const gradeSaveSchema = z.object({
  date: dateString,
  studentId: id,
  score: int.min(1, e.gradeRange).max(5, e.gradeRange).nullable(),
});
export const homeworkCreateSchema = z.object({ date: dateString, title: text, description: optText });
export const homeworkResultSchema = z.object({ studentId: id, percent: percent.nullable() });
export const dateQuerySchema = z.object({ date: dateString });

export const adjustmentCreateSchema = z.object({
  teacherId: id,
  month: monthString,
  kind: z.enum(['BONUS', 'FINE']),
  amount,
  reason: text,
});

export const directChatSchema = z.object({ userId: id });
export const messageCreateSchema = z.object({ text: z.string().trim().min(1, e.required).max(4000) });
/** Admin e'loni: matn yoki rasm, bir nechta guruh chatiga */
export const announcementSchema = z
  .object({ text: z.string().trim().max(4000).default(''), imageId: id.nullish(), groupIds: z.array(id).min(1, e.required).max(500) })
  .refine((v) => v.text || v.imageId, { message: e.required, path: ['text'] });
export const messagesQuerySchema = z.object({ before: z.string().datetime({ offset: true }).optional() });

export const passwordChangeSchema = z.object({ currentPassword: z.string().min(1, e.required), newPassword: passwordSchema });
const handle = z
  .string()
  .trim()
  .max(64)
  .transform((v) => v.replace(/^@/, ''))
  .nullish();
export const profileUpdateSchema = z.object({ telegram: handle, instagram: handle });
/** Yordam uchun Telegram username: @ yoki t.me/ bilan ham qabul qilinadi; bo'sh — o'chiq. */
/** AI haftalik limiti: null — cheklanmagan (istisnoda — rol standarti) */
const aiLimit = int.min(0).max(1000).nullable();
export const aiLimitsSchema = z.object({ teacher: aiLimit, student: aiLimit });
export const aiUserLimitSchema = z.object({ limit: aiLimit });

export const supportSchema = z.object({
  telegram: z
    .string()
    .trim()
    .transform((v) => v.replace(/^(https?:\/\/)?(t\.me\/)?@?/i, ''))
    .refine((v) => v === '' || /^[a-z]\w{3,31}$/i.test(v), e.invalidTelegram)
    .transform((v) => v || null),
});

const hayitDate = dateString.refine((v) => !Number.isNaN(Date.parse(v)), e.invalidDate).nullable();
export const hayitSchema = z.object({ ramazon: hayitDate, qurbon: hayitDate });
/** Bayram kartasi matni: uzunligi telefon ekraniga sig'adigan darajada */
export const festivalMessageSchema = z.object({ title: z.string().trim().min(1, e.required).max(80), text: z.string().trim().min(1, e.required).max(300) });

// --- Bildirishnomalar ---
export const pushDeviceSchema = z.object({
  token: z.string().trim().min(10).max(200),
  platform: z.enum(['ios', 'android', 'web']),
  app: z.enum(['mentor', 'student']),
});
export const pushDeviceRemoveSchema = z.object({ token: z.string().min(1) });
export const notificationReadSchema = z.object({ ids: z.array(id).max(200).optional() });
export const notificationSettingsSchema = z.object({ muted: z.array(z.enum(NOTIFICATION_KINDS)) });

// --- Oylik imtihon ---
export const examUpdateSchema = z.object({
  kind: z.enum(EXAM_KINDS).optional(),
  title: optText,
  startsAt: isoDateTime.nullish(),
  endsAt: isoDateTime.nullish(),
  testWeight: int.min(1, e.minOne).max(99).optional(),
  projectTask: optText,
  figmaUrl: z.string().trim().url(e.invalidUrl).nullish().or(z.literal('').transform(() => null)),
  aiReview: z.boolean().optional(),
  maxZipMb: int.min(1, e.minOne).max(100).optional(),
  offlineScale: int.min(2).max(1000).nullish(),
});

/** Savol: content + 4 variant (EdexTest formati). Chuqur tekshiruv serverda readQuestion bilan. */
export const examQuestionSchema = z.object({
  content: z.unknown(),
  options: z.array(z.object({ content: z.unknown(), isCorrect: z.boolean() })).length(4),
  imageFileId: z.string().nullish(),
  saveToBank: z.boolean().optional(),
});
export const reorderSchema = z.object({ ids: z.array(id).min(1).max(500) });
export const bankAddSchema = z.object({ ids: z.array(id).min(1).max(500) });
export const importCommitSchema = z.object({ rows: z.array(int.min(1)).min(1).max(500), target: z.enum(['bank', 'exam']) });

export const criterionSchema = z.object({ name: text, description: optText, maxPoints: int.min(1, e.minOne).max(100) });
export const criteriaSaveSchema = z
  .object({ criteria: z.array(criterionSchema).min(1).max(20), saveAsTemplate: z.string().trim().max(100).nullish() })
  .refine((v) => v.criteria.reduce((s, c) => s + c.maxPoints, 0) === 100, { message: e.criteriaSum, path: ['criteria'] });

export const answerSaveSchema = z.object({ answers: z.record(z.string(), z.string()) });
export const attemptSubmitSchema = answerSaveSchema.extend({ reason: z.enum(FINISH_REASONS).exclude(['AUTO']).default('SUBMITTED') });

export const offlinePointsSchema = z.object({
  results: z.array(z.object({ studentId: id, points: z.number().min(0).nullable() })).min(1),
});

export const reviewApproveSchema = z.object({
  scores: z.record(z.string(), int.min(0)),
  comment: optText,
});

export const retakeGrantSchema = z.object({ studentId: id, startsAt: isoDateTime });

export const questionLimitSchema = z.object({
  defaultMinQuestions: int.min(1).max(500),
  defaultMaxQuestions: int.min(1).max(500).nullable(),
});
export const questionRuleSchema = z
  .object({
    teacherId: z.string().min(1).nullish(),
    courseId: z.string().min(1).nullish(),
    minQuestions: int.min(1).max(500),
    maxQuestions: int.min(1).max(500).nullish(),
  })
  .refine((r) => r.teacherId || r.courseId, { message: e.ruleTarget, path: ['teacherId'] })
  .refine((r) => !r.maxQuestions || r.maxQuestions >= r.minQuestions, { message: e.maxLessThanMin, path: ['maxQuestions'] });

export type LoginInput = z.infer<typeof loginSchema>;
export type StudentCreateInput = z.infer<typeof studentCreateSchema>;
export type StudentUpdateInput = z.infer<typeof studentUpdateSchema>;
export type TeacherCreateInput = z.infer<typeof teacherCreateSchema>;
export type TeacherUpdateInput = z.infer<typeof teacherUpdateSchema>;
export type GroupCreateInput = z.infer<typeof groupCreateSchema>;
export type ScheduleSlotCreateInput = z.infer<typeof scheduleSlotCreateSchema>;

// ---------- Kurs rejasi ----------
export const planTermSchema = z.object({ term: text.pipe(z.string().max(120)), definition: z.string().trim().max(1000).default('') });
export const planLessonSchema = z.object({
  month: z.coerce.number().int().min(1).max(60),
  title: text.pipe(z.string().max(200)),
  content: z.string().max(50_000).default(''),
  terms: z.array(planTermSchema).max(100).default([]),
});
/** AI bilan boyitish: saqlanmagan qoralama ham bo'lishi mumkin */
export const planEnrichSchema = planLessonSchema.omit({ month: true }).extend({ content: z.string().max(15_000, uz.plan.enrichTooLong).default('') });
export const planReorderSchema = z.object({ ids: z.array(id).min(1).max(1000) });
export const planImportSchema = z.array(planLessonSchema).min(1).max(1000);
export const holidaySchema = z.object({ title: text.pipe(z.string().max(120)) });
export const lessonReportSchema = z
  .object({
    itemId: id,
    status: z.enum(['DONE', 'PARTIAL']),
    note: z.string().trim().max(4000).default(''),
    leftover: z.string().trim().max(4000).default(''),
  })
  .refine((r) => r.status === 'DONE' || r.leftover, { message: uz.plan.leftoverRequired, path: ['leftover'] });
/** «Hozir shu mavzudamiz» */
export const planPinSchema = z.object({ itemId: id });
/** Boshqa guruhdagi dars videosini tanlash */
export const lessonVideoPickSchema = z.object({ fileId: id });
export const extraLessonSchema = planLessonSchema.omit({ month: true }).extend({ afterLessonId: id.nullable() });
/** Kurs rejasidagi darsni bitta guruh uchun o'zgartirish */
export const lessonEditSchema = planLessonSchema.omit({ month: true });
/** TERMS — terminlardan (AI'siz), AI — konspektdan */
export const examGenerateSchema = z.object({
  mode: z.enum(['TERMS', 'AI']).default('TERMS'),
  topicIds: z.array(id).min(1).max(500),
  max: z.coerce.number().int().min(1).max(200),
});
export const projectLinkSchema = z.object({
  url: z.string().trim().url(e.invalidUrl).refine((u) => /^https?:\/\//i.test(u), e.invalidUrl).pipe(z.string().max(1000)),
});
export const CONTENT_VIEW_KINDS = ['LESSON', 'ASSIGNMENT'] as const;
export type ContentViewKind = (typeof CONTENT_VIEW_KINDS)[number];
/** Darsni ko'rgani serverda belgilanadi (dars yoki video ochilganda), klient faqat vazifani yuboradi */
export const contentViewSchema = z.object({ kind: z.literal('ASSIGNMENT'), itemIds: z.array(id).min(1).max(200) });
export const videoRemindSchema = z.object({ itemId: id });

// ---------- Foundation yo'nalish testi ----------
export const foundationWindowSchema = z.object({ startsAt: isoDateTime, endsAt: isoDateTime });
/** Guruhsiz Foundation imtihoni: akkaunt bo'lmasa ochiladi (yoki `studentId` — mavjudi) */
export const leadFoundationSchema = leadConvertSchema.omit({ groupId: true, joinedAt: true }).extend({ startsAt: isoDateTime, endsAt: isoDateTime });
/** content/options formati `readQuestion` (@edex/shared/exam) bilan serverda tekshiriladi */
export const foundationQuestionSchema = z.object({
  section: z.enum(['LITERACY', 'PROGRAMMING', 'CYBER']),
  content: z.unknown(),
  options: z.array(z.unknown()),
  imageFileId: z.string().nullish(),
});

const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);

/** «Keldim/ketdim» — mobil ilovadan (vaqt — server vaqti) */
export const checkInSchema = z.object({
  kind: z.enum(['IN', 'OUT']),
  latitude: lat,
  longitude: lng,
  accuracy: z.number().min(0).max(100_000),
  mocked: z.boolean().optional(),
});

export const branchSettingsSchema = z
  .object({
    latitude: lat.nullable(),
    longitude: lng.nullable(),
    radiusM: z.number().int().min(30).max(2000),
    teacherLateMinutes: z.number().int().min(1).max(180).nullable(),
  })
  .refine((v) => (v.latitude == null) === (v.longitude == null), { message: e.invalidCoords, path: ['longitude'] });
