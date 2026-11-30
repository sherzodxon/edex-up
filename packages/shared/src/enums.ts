export const ROLES = ['ADMIN', 'TEACHER', 'STUDENT'] as const;
export const STUDENT_STATUSES = ['ACTIVE', 'FROZEN', 'LEFT'] as const;
export const COURSE_TYPES = ['COMPUTER', 'LANGUAGE'] as const;
export const EXAM_TYPES = ['TEST', 'PROJECT', 'MIXED'] as const;
export const GROUP_STATUSES = ['ACTIVE', 'FINISHED'] as const;

export const PAYMENT_METHODS = ['CASH', 'CARD', 'TRANSFER'] as const;
/** Hozircha faqat naqd qabul qilinadi; karta/o'tkazma yoqilganda shu ro'yxatga qo'shiladi. */
export const ENABLED_PAYMENT_METHODS = ['CASH'] as const;
export const EXPENSE_CATEGORIES = ['RENT', 'UTILITIES', 'MARKETING', 'SUPPLIES', 'TAXES', 'OTHER'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const ATTENDANCE_STATUSES = ['PRESENT', 'LATE', 'ABSENT'] as const;
export const COIN_RULE_KINDS = ['MANUAL', 'ATTENDANCE_PRESENT', 'ATTENDANCE_LATE', 'ATTENDANCE_ABSENT'] as const;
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
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export type Role = (typeof ROLES)[number];
export type StudentStatus = (typeof STUDENT_STATUSES)[number];
export type CourseType = (typeof COURSE_TYPES)[number];
export type ExamType = (typeof EXAM_TYPES)[number];
export type GroupStatus = (typeof GROUP_STATUSES)[number];
