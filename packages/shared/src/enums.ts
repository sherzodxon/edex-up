export const ROLES = ['ADMIN', 'TEACHER', 'STUDENT'] as const;
export const STUDENT_STATUSES = ['ACTIVE', 'FROZEN', 'LEFT'] as const;
export const COURSE_TYPES = ['COMPUTER', 'LANGUAGE'] as const;
/** O'rgatiladigan til — so'zlarni ovozli o'qish uchun */
export const COURSE_LANGUAGES = ['en', 'ru', 'de', 'ar'] as const;
export const SPEECH_LOCALE = { en: 'en-US', ru: 'ru-RU', de: 'de-DE', ar: 'ar-SA' } as const;
export const EXAM_TYPES = ['TEST', 'PROJECT', 'MIXED'] as const;
export const GROUP_STATUSES = ['ACTIVE', 'FROZEN', 'FINISHED'] as const;
/** Guruhdagi holat: PENDING — qo'shilgan, hali faollashtirilmagan (oylik hisoblanmaydi) */
export const MEMBER_STATUSES = ['PENDING', 'ACTIVE', 'FROZEN'] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const PAYMENT_METHODS = ['CASH', 'CARD', 'CLICK', 'PAYME', 'TRANSFER'] as const;
export const EXPENSE_CATEGORIES = ['RENT', 'UTILITIES', 'MARKETING', 'SUPPLIES', 'TAXES', 'OTHER'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
/** Kassa yozuvi: qo'shildi, olindi, sanaldi */
export const CASH_ENTRY_KINDS = ['IN', 'OUT', 'COUNT'] as const;
export type CashEntryKind = (typeof CASH_ENTRY_KINDS)[number];
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const ATTENDANCE_STATUSES = ['PRESENT', 'LATE', 'ABSENT'] as const;
export const COIN_TX_KINDS = ['RULE', 'ATTENDANCE', 'EXAM', 'ADJUST', 'PURCHASE'] as const;
export type CoinTxKind = (typeof COIN_TX_KINDS)[number];
export const COIN_RULE_KINDS = ['MANUAL', 'ATTENDANCE_PRESENT', 'ATTENDANCE_LATE', 'ATTENDANCE_ABSENT', 'EXAM_RESULT', 'GRADE', 'HOMEWORK_RESULT', 'PAYMENT_ON_TIME'] as const;
export const SHOP_ORDER_STATUSES = ['PENDING', 'DELIVERED', 'CANCELLED'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
export type CoinRuleKind = (typeof COIN_RULE_KINDS)[number];
export type ShopOrderStatus = (typeof SHOP_ORDER_STATUSES)[number];

export const NOTIFICATION_KINDS = [
  'CHAT',
  'COIN',
  'GRADE',
  'HOMEWORK',
  'PAYMENT',
  'ORDER',
  'SALARY',
  'SCHEDULE',
  'LESSON_REMINDER',
  'EXAM',
  /** ustozga: davomat/baho qo'yilmagan, oylik imtihon tuzilmagan */
  'TASK',
  /** o'quvchiga: yangi dars yoki vazifa */
  'LESSON',
  /** o'quvchiga: darsga kelmadi */
  'ATTENDANCE',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** Ota-onalar boti xabarlari (har birini ota-ona o'chira oladi). PAYMENT — to'lov va qarz */
export const PARENT_NOTICE_KINDS = ['ATTENDANCE', 'SCHEDULE', 'PAYMENT', 'EXAM', 'COIN'] as const;
export type ParentNoticeKind = (typeof PARENT_NOTICE_KINDS)[number];

/** Vazifani tekshirish: keyingi darsda / platformada ustoz / platformada AI taklifi + ustoz */
export const ASSIGNMENT_CHECKS = ['IN_CLASS', 'MANUAL', 'AI'] as const;
export type AssignmentCheck = (typeof ASSIGNMENT_CHECKS)[number];
/** O'quvchi qanday topshiradi (bir nechtasi birga bo'lishi mumkin) */
export const SUBMISSION_FORMATS = ['ZIP', 'GITHUB', 'LINK', 'IMAGE', 'TEXT', 'FLAG'] as const;
export type SubmissionFormat = (typeof SUBMISSION_FORMATS)[number];
export const MAX_SUBMISSION_IMAGES = 10;

export const EXAM_KINDS = ['TEST', 'PROJECT', 'MIXED', 'OFFLINE'] as const;
export const EXAM_STATUSES = ['NOT_CREATED', 'DRAFT', 'SCHEDULED', 'ACTIVE', 'GRADING', 'FINISHED'] as const;
export const FINISH_REASONS = ['SUBMITTED', 'TIME_UP', 'VIOLATION', 'AUTO'] as const;
export type ExamKind = (typeof EXAM_KINDS)[number];
export type ExamStatus = (typeof EXAM_STATUSES)[number];
export type FinishReason = (typeof FINISH_REASONS)[number];

/** Lid qayerdan keldi */
export const LEAD_SOURCES = ['INSTAGRAM', 'TELEGRAM', 'FRIEND', 'WALK_IN', 'CALL', 'BANNER', 'SITE', 'OTHER'] as const;
export const LEAD_LOST_REASONS = ['PRICE', 'TIME', 'LOCATION', 'OTHER_CENTER', 'NO_ANSWER', 'CHANGED_MIND', 'WRONG_NUMBER', 'OTHER'] as const;
export const LEAD_EVENT_KINDS = ['CREATED', 'APPLIED', 'NOTE', 'MOVED', 'ASSIGNED', 'TRIAL', 'WON', 'LOST', 'REOPENED', 'RETURNED', 'FOUNDATION'] as const;
/** Nega ketdi. TRANSFER va FINISHED yo'qotish hisoblanmaydi (`isLost`) */
export const LEAVE_REASONS = ['PRICE', 'TIME', 'LOCATION', 'OTHER_CENTER', 'NO_INTEREST', 'NO_RESULT', 'EXAM_FAILED', 'TEACHER', 'HEALTH', 'MOVED', 'NO_ANSWER', 'FINISHED', 'TRANSFER', 'OTHER'] as const;
export type LeaveReason = (typeof LEAVE_REASONS)[number];
/** O'quvchi yoki ota-onasi bilan suhbat natijasi */
export const CONTACT_RESULTS = ['TALKED', 'PROMISED', 'NO_ANSWER', 'WRONG_NUMBER'] as const;
export type ContactResult = (typeof CONTACT_RESULTS)[number];
/** Dashboard kartasi bosilganda ochiladigan o'quvchilar ro'yxati turlari */
export const STAT_PEOPLE_KINDS = ['NEW', 'LEFT', 'FIRST_PAID', 'ABSENT', 'NO_GROUP'] as const;
export type StatPeopleKind = (typeof STAT_PEOPLE_KINDS)[number];
export type LeadSource = (typeof LEAD_SOURCES)[number];
export type LeadLostReason = (typeof LEAD_LOST_REASONS)[number];
export type LeadEventKind = (typeof LEAD_EVENT_KINDS)[number];
export type LeadStatus = 'OPEN' | 'WON' | 'LOST';

export type Role = (typeof ROLES)[number];
export type StudentStatus = (typeof STUDENT_STATUSES)[number];
export type CourseType = (typeof COURSE_TYPES)[number];
export type CourseLanguage = (typeof COURSE_LANGUAGES)[number];
export type ExamType = (typeof EXAM_TYPES)[number];
export type GroupStatus = (typeof GROUP_STATUSES)[number];

/** Yordamchi ustoz ruxsatlari (admin belgilaydi). Asosiy ustozda hammasi bor. */
export const ASSISTANT_PERMISSIONS = ['ATTENDANCE', 'GRADES', 'HOMEWORK', 'COINS', 'LESSONS', 'PLAN', 'EXAMS', 'CHAT'] as const;
export type AssistantPermission = (typeof ASSISTANT_PERMISSIONS)[number];

/** null — cheklovsiz (admin yoki asosiy ustoz); massiv — yordamchi ustoz ruxsatlari. */
export function assistantPerms(user: { role: string; teacherProfile?: { isAssistant: boolean; permissions: string[] } | null } | null | undefined) {
  return user?.role === 'TEACHER' && user.teacherProfile?.isAssistant ? (user.teacherProfile.permissions as AssistantPermission[]) : null;
}
/** Guruh ichidagi bo'lim. Cheklangan adminga imtihon, coin va chat — o'z ruxsati bilan, qolgani STUDY bilan ochiladi. */
export const canDo = (user: (Parameters<typeof assistantPerms>[0] & AdminLike) | null | undefined, p: AssistantPermission) => {
  if (user?.role === 'ADMIN' && (p === 'EXAMS' || p === 'COINS' || p === 'CHAT')) return adminCan(user, p);
  const perms = assistantPerms(user);
  return !perms || perms.includes(p);
};

/** Admin panel lavozimlari. DIRECTOR — cheklovsiz; qolganlari faqat `permissions` dagi bo'limlar. */
export const ADMIN_POSITIONS = ['DIRECTOR', 'ADMINISTRATOR', 'ACCOUNTANT', 'OTHER'] as const;
export type AdminPosition = (typeof ADMIN_POSITIONS)[number];
export const ADMIN_PERMISSIONS = ['STUDENTS', 'LEADS', 'STUDY', 'TEACHERS', 'EXAMS', 'PAYMENTS', 'FINANCE', 'REPORTS', 'COINS', 'FACE', 'CHAT', 'TASKS'] as const;
export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];
/** Lavozim tanlanganda belgilanadigan ruxsatlar (direktor o'zgartira oladi) */
export const POSITION_PRESETS: Record<AdminPosition, readonly AdminPermission[]> = {
  DIRECTOR: [],
  ADMINISTRATOR: ['STUDENTS', 'LEADS', 'STUDY', 'EXAMS', 'PAYMENTS', 'COINS', 'FACE', 'CHAT'],
  ACCOUNTANT: ['PAYMENTS', 'FINANCE', 'REPORTS'],
  OTHER: [],
};

type AdminLike = { role: string; adminProfile?: { position: string; permissions: string[] } | null } | null | undefined;
export const isDirector = (u: AdminLike) => u?.role === 'ADMIN' && u.adminProfile?.position === 'DIRECTOR';
/** Admin shu ruxsatlardan kamida bittasiga egami. Direktor — doim; profili yo'q admin — hech qachon. */
export const adminCan = (u: AdminLike, ...any: AdminPermission[]) => isDirector(u) || (u?.role === 'ADMIN' && any.some((p) => u.adminProfile?.permissions.includes(p)));
