import type { GroupImportEntry } from './schemas';
import type { FestivalId, FestivalMessage } from './utils/festival';
import type { Period } from './utils/period';
import type { DatedLesson } from './utils/schedule';
import type {
  AssignmentCheck,
  AssistantPermission,
  SubmissionFormat,
  AttendanceStatus,
  CoinRuleKind,
  CoinTxKind,
  NotificationKind,
  ExamKind,
  ExamStatus,
  FinishReason,
  CourseLanguage,
  CourseType,
  ExamType,
  ExpenseCategory,
  GroupStatus,
  MemberStatus,
  CashEntryKind,
  PaymentMethod,
  Role,
  ShopOrderStatus,
  StudentStatus,
  LeadEventKind,
  LeadLostReason,
  LeadSource,
  LeadStatus,
  ContactResult,
  LeaveReason,
  AdminPermission,
  AdminPosition,
} from './enums';
import type { PromiseState, RiskReason } from './utils/retention';
import type { FoundationSection, FoundationTrack, FoundationVerdict } from './utils/foundation';

/** API javob tiplari. Sanalar JSON'da ISO string. */
export type AuthUser = {
  id: string;
  role: Role;
  firstName: string;
  lastName: string;
  username: string | null;
  phone: string | null;
  /** ustozda: yordamchi bo'lsa ruxsatlar (`assistantPerms`, `canDo`) */
  teacherProfile?: { isAssistant: boolean; permissions: string[] } | null;
  /** adminda: lavozim va ruxsatlar (`adminCan`) */
  adminProfile?: { position: string; permissions: string[] } | null;
};

/** Admin panel xodimi */
export type StaffRow = { id: string; firstName: string; lastName: string; username: string; isActive: boolean; createdAt: string; adminProfile: { position: AdminPosition; permissions: AdminPermission[] } | null };

export type AuthResponse = { accessToken: string; refreshToken: string; user: AuthUser };

export type Paginated<T> = { items: T[]; total: number; page: number; pageSize: number };

export type GroupRef = { id: string; name: string };

export type StudentRow = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  isActive: boolean;
  createdAt: string;
  /** ro'yxatda: profil yoki yuz rasmi */
  photoPath?: string | null;
  studentProfile: {
    birthDate: string | null;
    parentName: string | null;
    parentPhone: string | null;
    note: string | null;
    status: StudentStatus;
  } | null;
  studentGroups: { group: GroupRef }[];
};

type PersonName = { id: string; firstName: string; lastName: string };
export type LeadStageRow = { id: string; name: string };
export type LeadRow = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  parentName: string | null;
  parentPhone: string | null;
  birthDate: string | null;
  courseId: string | null;
  course: { id: string; name: string; isFoundation: boolean; foundationTrack: FoundationTrack | null } | null;
  source: LeadSource | null;
  school: string | null;
  district: string | null;
  availability: string | null;
  status: LeadStatus;
  stageId: string | null;
  stageAt: string;
  assignee: PersonName | null;
  trialDate: string | null;
  trialGroup: GroupRef | null;
  lostReason: LeadLostReason | null;
  lostNote: string | null;
  closedAt: string | null;
  /** foundationExam — guruhsiz imtihon; urinishlar yangisidan boshlab */
  student: (PersonName & { foundationExam: { endsAt: string; attempts: { finished: boolean; total: number | null; verdict: FoundationVerdict | null }[] } | null }) | null;
  createdAt: string;
};
/** O'quvchining Foundation holati: guruhsiz imtihon oynasi, eng so'nggi natija va qaysi yo'nalishlar ochiq */
export type LeadFoundation = {
  exam: { startsAt: string; endsAt: string } | null;
  attempts: number;
  inProgress: boolean;
  result: FoundationResult | null;
  allowed: FoundationTrack[];
  /** guruhsiz imtihon qoidabuzarlik bilan yopilgan */
  reopen: { used: number; leftMs: number } | null;
};
export type LeadBoard = { stages: LeadStageRow[]; leads: LeadRow[] };
export type LeadEventRow = { id: string; kind: LeadEventKind; text: string | null; createdAt: string; actor: PersonName | null };
/** Umumiy tarix (barcha lidlar bo'yicha) */
export type LeadHistoryRow = LeadEventRow & { lead: { id: string; firstName: string; lastName: string; phone: string; status: LeadStatus } };
export type LeadDetail = LeadRow & {
  events: LeadEventRow[];
  /** lid shu o'quvchidan qaytgan yoki shu raqamli o'quvchi bazada bor */
  existingStudent: PersonName | null;
  foundation: LeadFoundation;
  /** shu raqamli boshqa lidlar (aka-uka yoki takror) */
  samePhone: { id: string; firstName: string; lastName: string; status: LeadStatus }[];
};
/** Ochiq ariza sahifasi uchun (tokensiz) */
export type LeadFormInfo = { enabled: boolean; courses: { id: string; name: string }[] };
export type LeadReport = {
  total: number;
  won: number;
  lost: number;
  open: number;
  /** lid qo'shilganidan o'quvchi bo'lguncha o'rtacha kun */
  daysToWon: number | null;
  funnel: { id: string; name: string; reached: number; lost: number }[];
  sources: { source: LeadSource | null; total: number; won: number }[];
  reasons: { reason: LeadLostReason; count: number }[];
  flow: { month: string; created: number; won: number; lost: number }[];
};
/** Lidni yozish mumkin bo'lgan guruh: yaqin dars kunlari bilan */
export type LeadGroupOption = {
  id: string;
  name: string;
  courseId: string | null;
  course: string | null;
  isFoundation: boolean;
  /** Foundation'dan o'tish shart bo'lgan yo'nalish */
  track: FoundationTrack | null;
  teacher: string | null;
  students: number;
  capacity: number | null;
  slots: { weekday: number; startTime: string; endTime: string }[];
  dates: string[];
};

export type TeacherRow = {
  id: string;
  firstName: string;
  lastName: string;
  username: string;
  isActive: boolean;
  createdAt: string;
  photoPath?: string | null;
  teacherProfile: { salaryPercent: number; note: string | null; isAssistant: boolean; permissions: AssistantPermission[] } | null;
  _count: { teachingGroups: number; assistingGroups?: number };
};

export type Course = {
  id: string;
  name: string;
  type: CourseType;
  examType: ExamType;
  monthlyPrice: number;
  language: CourseLanguage | null;
  isFoundation: boolean;
  foundationTrack: FoundationTrack | null;
  isActive: boolean;
};

export type Room = { id: string; name: string; capacity: number };

export type Person = { id: string; firstName: string; lastName: string };

export type SlotRow = {
  id: string;
  groupId: string;
  weekday: number;
  startTime: string;
  endTime: string;
  roomId: string | null;
  room: Room | null;
  /** darsni yordamchi ustoz o'tadi */
  assistantId?: string | null;
  assistant?: Person | null;
  /** vaqtincha ko'chirilgan darslar (oxirgi haftadan boshlab) */
  moves?: SlotMove[];
};

/** Bitta darsning ko'chirilishi; `toDate === fromDate` — faqat vaqti (yoki xonasi) o'zgargan */
export type SlotMove = {
  id: string;
  fromDate: string;
  toDate: string;
  startTime: string;
  endTime: string;
  roomId: string | null;
  room: Room | null;
  reason: string;
};

export type LessonMoveRow = SlotMove & {
  /** jadvaldagi asl vaqti */
  oldStart: string;
  oldEnd: string;
  group: { id: string; name: string };
  authorName: string | null;
  /** hali boshlanmagan — bekor qilish mumkin */
  canCancel: boolean;
};
/**
 * Ishlab turgan guruh faylining bitta qatori.
 * NEW — akkaunt ochiladi; ACCOUNT — akkaunti bor, guruhga qo'shiladi; MEMBER — guruhda bor, faqat qoldig'i yoziladi; SAME — o'zgarish yo'q
 */
export type GroupImportRow = {
  row: number;
  name: string;
  phone: string;
  error: string | null;
  kind: 'NEW' | 'ACCOUNT' | 'MEMBER' | 'SAME' | null;
  data: GroupImportEntry | null;
};
/** Yangi akkauntlarning loginlari: parol faqat shu javobda */
export type GroupImportResult = { added: number; issued: { id: string; name: string; login: string; password: string }[] };

/** Ko'chirish oynasi uchun: yaqin darslar va xonalar */
export type LessonMoveOptions = {
  /** `moved` — allaqachon ko'chirilgan (hali o'tmagan): qayta ko'chirish mumkin */
  lessons: { slotId: string; date: string; startTime: string; endTime: string; moved?: { toDate: string; startTime: string; endTime: string } }[];
  rooms: Room[];
};

export type GroupRow = {
  id: string;
  name: string;
  courseId: string | null;
  teacherId: string | null;
  roomId: string | null;
  monthlyPrice: number;
  startDate: string;
  endDate: string | null;
  /** ishlab turgan guruh tizimga o'tgan sana (oylik shu kundan) */
  importedFrom: string | null;
  status: GroupStatus;
  course: Course | null;
  teacher: Person | null;
  room: Room | null;
  /** yordamchi ustozlar */
  assistants?: { user: Person }[];
  _count: { students: number };
  /** ro'yxatda — faqat faollashtirilmaganlar */
  students?: { studentId: string }[];
};

export type GroupMember = {
  studentId: string;
  joinedAt: string;
  status: MemberStatus;
  /** oylik shu kundan hisoblanadi */
  activatedAt: string | null;
  /** 100 — to'lovdan ozod */
  discountPercent: number;
  /** shu o'quvchi uchun ustoz ulushi; null — ustozning umumiy foizi */
  teacherPercent: number | null;
  student: Person & { phone: string };
};

/** Muzlatish davri. student yo'q — butun guruh; to — qayta boshlangan kun, null — hali muzlatilgan */
export type FreezeRow = { id: string; student: Person | null; group: string; from: string; to: string | null; reason: string; by: string | null };
export type GroupDetail = Omit<GroupRow, 'students'> & { slots: SlotRow[]; students: GroupMember[]; freezes: FreezeRow[] };

export type ScheduleItem = SlotRow & {
  group: {
    id: string;
    name: string;
    teacher: Person | null;
    course: { id: string; name: string } | null;
    room: Room | null;
    /** faol o'quvchilar */
    students: number;
    /** jadval bo'yicha shu kungacha o'tgan darslar */
    held: number;
  };
};

/** Hafta jadvalidagi dars: aniq sanada, ko'chirilgani — yangi kunida */
export type WeekLesson = DatedLesson & {
  slotId: string;
  /** jadvaldagi asl vaqti va xonasi */
  oldStart: string;
  oldEnd: string;
  usualRoomId: string | null;
  /** ko'chirilgan bo'lsa */
  moveId: string | null;
  room: Room | null;
  /** darsni o'tadigan odam (yordamchi bo'lsa — u) */
  teacher: Person | null;
  /** guruhning asosiy ustozi */
  groupTeacherId: string | null;
  course: { id: string; name: string } | null;
  students: number;
  /** ko'chirib bo'lmasa — sababi */
  locked: 'marked' | 'started' | 'old' | 'notOwner' | null;
};
export type WeekView = {
  /** dushanba */
  from: string;
  lessons: WeekLesson[];
  /** markazning shu haftadagi hamma darslari — band xona va ustozni ko'rsatish uchun */
  all: DatedLesson[];
  holidays: { date: string; title: string }[];
  rooms: Room[];
};

/** Davr ko'rsatkichi: shu davr va solishtiriladigan oldingi davr */
export type PeriodValue = { value: number; prev: number };
/** Oylik reja va fakt; plan null — reja qo'yilmagan */
export type PlanValue = { plan: number | null; fact: number };
export type MonthPlanRow = { month: string; income: PlanValue; newStudents: PlanValue };

export type AdminStats = {
  period: Period;
  previous: Period;
  /** hozirgi holat (davrga bog'liq emas); noGroup — faol, lekin faol guruhda yo'q */
  students: { total: number; active: number; frozen: number; left: number; noGroup: number };
  newStudents: PeriodValue;
  /** guruhdan chiqib, boshqa faol guruhda qolmagan o'quvchilar */
  leftStudents: PeriodValue;
  /** birinchi to'lovi shu davrda bo'lgan o'quvchilar */
  firstPayments: PeriodValue;
  leads: PeriodValue;
  trials: PeriodValue;
  won: PeriodValue;
  lost: PeriodValue;
  /** shu davrda eng ko'p lid yo'qotilgan bosqich */
  lostStage: { name: string; count: number } | null;
  income: PeriodValue;
  expenses: PeriodValue;
  payouts: PeriodValue;
  debt: { total: number; count: number };
  /** joriy oy rejasi (tanlangan davrga bog'liq emas) */
  plan: MonthPlanRow;
  /** kelgan / belgilangan (null — belgi yo'q) */
  attendance: { value: number | null; prev: number | null };
  /** faol guruhlar; seated/capacity — faqat xonasi belgilangan guruhlar bo'yicha */
  groups: { count: number; students: number; seated: number; capacity: number };
  teachers: number;
  /** hozir e'tibor talab qiladigan ishlar */
  attention: { pendingLessons: number; staleLeads: number; trialsToday: number; pendingOrders: number; /** guruhda, lekin hali faollashtirilmagan */ pendingMembers: number; chargesMissing: boolean; atRisk: number; promisesDue: number; overdueTasks: number };
  /** faol guruhlardagi o'quvchilar — kurs bo'yicha */
  byCourse: { name: string; type: string; students: number; groups: number }[];
  /** oxirgi 12 oy (eski → yangi): tushum va chiqim (xarajat + ustozlarga to'langan) */
  months: { month: string; income: number; outflow: number }[];
  /** davr oxiridagi oy ustoz reytingi (0–10), yuqoridan */
  teacherTop: { id: string; name: string; score: number; rank: number }[];
};
/** Dashboard kartasi ortidagi o'quvchilar ro'yxati */
export type StatPeople = {
  total: number;
  rows: { id: string; firstName: string; lastName: string; phone: string | null; photoPath: string | null; groups: string[]; date: string | null; amount: number | null; count: number | null }[];
};

export type StudentMe = StudentRow;

export type MyGroup = {
  joinedAt: string;
  /** o'zi yoki guruhi muzlatilgan (jadvali bo'sh keladi) */
  frozen: boolean;
  group: {
    id: string;
    name: string;
    course: { name: string } | null;
    teacher: Person | null;
    room: Room | null;
    slots: SlotRow[];
  };
};

// ---------- LMS ----------
/** Video tomosha havolasi: `url` — to'liq manzil (Bunny HLS), `path` — API'dagi /media yo'li */
export type VideoLink = { path?: string; url?: string; hls?: boolean };
export type FileMeta = { id: string; originalName: string; size: number };

export type MySubmission = {
  id: string;
  submittedAt: string;
  aiStatus?: 'NONE' | 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED';
  /** AI izohi — o'quvchi darhol ko'radi (ballarsiz); ustoz mezon ballari va foiz taklifini ham ko'radi */
  aiResult?: TaskAiResult | null;
  grade: number | null;
  feedback: string | null;
  file: FileMeta | null;
  githubUrl: string | null;
  githubSha: string | null;
  url: string | null;
  text: string | null;
  images: { id: string; path: string }[];
  attempts: number;
  late: boolean;
  /** kod validatori (zip/GitHub) */
  validation: ValidationReport | null;
  /** FLAG: oxirgi yuborilgan flag to'g'rimi */
  flagOk: boolean | null;
};

/** Ustoz: o'xshash topshiriqlar juftlari (ko'chirmachilik) */
export type SimilarityPair = { a: Person; b: Person; percent: number };

export type TaskAiIssue = { file: string; line: number; severity: 'error' | 'warning'; message: string; fix: string };
export type TaskAiResult = {
  summary: string;
  strengths: string[];
  weaknesses: string[];
  suggestions: string[];
  /** mezonlar usuli: aniq xatolar (fayl:qator, qanday tuzatish) */
  issues?: TaskAiIssue[];
  /** mezon bo'yicha izoh; `score`, `maxPoints` — faqat ustozga. Nom va maks. ball tekshiruv paytidagisi: vazifa keyin tahrirlansa ham o'zgarmaydi (eski yozuvlarda yo'q) */
  criteria?: { criterionId: string; name?: string; maxPoints?: number; score?: number; comment: string }[];
  /** faqat ustozga: taklif qilingan foiz */
  percent?: number;
};

export type ValidationIssue = { file: string; line?: number; severity: 'error' | 'warning'; rule: string; message: string; detail?: string };
export type ValidationReport = { errors: number; warnings: number; checked: number; issues: ValidationIssue[] };

export type Assignment = {
  id: string;
  title: string;
  description: string | null;
  dueAt: string | null;
  acceptLate: boolean;
  maxSizeMb: number;
  aiHelp: boolean;
  checkMode: AssignmentCheck;
  formats: SubmissionFormat[];
  maxAttempts: number;
  /** IN_CLASS: tekshiriladigan dars kuni */
  checkDate: string | null;
  requiredFiles: string[];
  /** FLAG o'rnatilganmi (xeshning o'zi klientga ketmaydi) */
  hasFlag: boolean;
  /** AI usuli mezonlari */
  criteria: { id: string; name: string; description: string | null; maxPoints: number }[];
  /** IN_CLASS: Mentor'dagi uyga vazifa (baho shu orqali) */
  homework?: { id: string } | null;
  /** ustoz materiallari: havola (url) yoki rasm (imagePath) */
  attachments: { id: string; url: string | null; title: string | null; imagePath: string | null }[];
  _count: { submissions: number };
  /** Faqat ustoz uchun: baholanmagan topshiriqlar soni */
  toGrade?: number;
  /** Faqat o'quvchi uchun: o'zining topshirig'i (0 yoki 1 ta) */
  submissions?: MySubmission[];
};

export type SubmissionRow = { student: Person; submission: MySubmission | null };

export type TopicSummary = {
  id: string;
  title: string;
  body: string | null;
  position: number;
  _count: { vocab: number; questions: number };
  /** faqat o'quvchiga: bugun takrorlanadigan so'zlar */
  due?: number;
};

export type Unit = { id: string; title: string; position: number; topics: TopicSummary[] };

/** Unit nusxalash uchun guruh (o'zi staff bo'lgan) */
export type UnitSource = { id: string; name: string; course: string | null; units: { id: string; title: string; topics: number }[] };

/** `box`, `due` — faqat o'quvchining o'ziga (yodlash bosqichi, bugun takrorlash kerakmi) */
export type VocabItem = { id: string; word: string; translation: string; example: string | null; box?: number; due?: boolean };

export type Question = { id: string; text: string; options: string[]; correctIndex?: number };

export type Attempt = { id: string; score: number; total: number; createdAt: string; student?: Person };

export type TopicDetail = {
  id: string;
  title: string;
  body: string | null;
  position: number;
  language: CourseLanguage | null;
  vocab: VocabItem[];
  /** faqat ustozga: kim nechta so'zni yodlagan */
  learners?: { student: Person; learned: number; started: number }[];
  questions: Question[];
  attempts: Attempt[];
};

export type AttemptResult = {
  score: number;
  total: number;
  results: { questionId: string; chosen: number; correctIndex: number }[];
};

export type GroupInfo = {
  id: string;
  name: string;
  course: { name: string; type: CourseType; isFoundation: boolean } | null;
  teacher: Person | null;
  access: 'staff' | 'member';
};

// ---------- Moliya ----------
type Voidable = { voidedAt: string | null; voidReason: string | null };

export type PaymentRow = Voidable & {
  id: string;
  studentId: string | null;
  studentName: string;
  groupName: string;
  amount: number;
  method: PaymentMethod;
  paidAt: string;
  note: string | null;
};

/** Guruh moliyasi. Balans — faqat shu guruh yozuvlari bo'yicha. teacherShare, teacherPercent — FINANCE ruxsati bo'lsa. */
export type GroupFinance = {
  month: string;
  charged: number;
  paid: number;
  debt: number;
  debtors: number;
  teacherShare: number | null;
  rows: {
    student: Person;
    current: boolean;
    status: MemberStatus;
    activatedAt: string | null;
    discountPercent: number;
    teacherPercent: number | null;
    /** shu oyning asosiy oyligi (ayirmalarsiz); null — hisoblanmagan */
    monthly: number | null;
    charged: number;
    paid: number;
    balance: number;
  }[];
};

/** To'lov cheki. balance — shu paytdagi umumiy balans (o'quvchi o'chirilgan bo'lsa null) */
export type PaymentReceipt = PaymentRow & { number: number; receivedBy: string | null; balance: number | null };

export type ChargeRow = Voidable & {
  id: string;
  kind: 'MONTHLY' | 'MANUAL' | 'EXCUSED' | 'FROZEN' | 'OPENING';
  studentId: string | null;
  student: Person | null;
  groupName: string;
  month: string;
  amount: number;
  discountPercent: number;
  note: string | null;
};

export type ExpenseRow = Voidable & {
  id: string;
  category: ExpenseCategory;
  amount: number;
  method: PaymentMethod;
  spentAt: string;
  note: string | null;
};

export type PayoutRow = Voidable & {
  id: string;
  teacherName: string;
  month: string;
  amount: number;
  method: PaymentMethod;
  paidAt: string;
  note: string | null;
};

/** Kassadagi bitta harakat; amount ishorali. entry — qo'lda yozilgan (bekor qilsa bo'ladi) */
export type CashLine = {
  id: string;
  kind: 'PAYMENT' | 'EXPENSE' | 'PAYOUT' | CashEntryKind;
  amount: number;
  at: string;
  title: string;
  note: string | null;
  counted: number | null;
};
export type CashDay = {
  date: string;
  opening: number;
  income: number;
  outcome: number;
  /** sanashda chiqqan farqlar yig'indisi */
  difference: number;
  closing: number;
  /** hozir kassada bo'lishi kerak bo'lgan summa (tanlangan kunga bog'liq emas) */
  balance: number;
  /** oxirgi sanash */
  lastCount: { at: string; by: string | null; difference: number } | null;
  /** shu kungi to'lovlar turi bo'yicha */
  byMethod: Record<PaymentMethod, number>;
  lines: CashLine[];
};

export type PaginatedSum<T> = Paginated<T> & { sum: number };

/** Oxirgi suhbat */
export type LastContact = { result: ContactResult; note: string | null; promiseDate: string | null; at: string; by: string | null };
export type DebtorRow = {
  student: Person & { phone: string };
  charged: number;
  paid: number;
  balance: number;
  contact: LastContact | null;
  /** va'da holati; va'da bo'lmasa null */
  promise: PromiseState | null;
  /** qarz qaysi oylardan qolgan, eskidan yangiga */
  months: { month: string; amount: number }[];
};
export type StudentContacts = {
  student: Person & { phone: string | null; parentName: string | null; parentPhone: string | null };
  contacts: (LastContact & { id: string })[];
};
export type RiskRow = Person & {
  phone: string | null;
  photoPath: string | null;
  groups: { id: string; name: string }[];
  score: number;
  reasons: RiskReason[];
  contact: LastContact | null;
};
/** Admin: o'quvchi sahifasining tepasi va umumiy ma'lumoti */
export type StudentOverview = {
  student: StudentRow;
  /** hozirgilari oldin, keyin chiqib ketganlari */
  groups: { group: GroupRef; course: string | null; teacher: string | null; joinedAt: string; leftAt: string | null; /** hozir shu guruhda o'qiyapti */ active: boolean; status: MemberStatus; activatedAt: string | null; discountPercent: number }[];
  freezes: FreezeRow[];
  balance: number;
  coins: number;
  risk: { score: number; reasons: RiskReason[] } | null;
  /** yakunlangan oylik imtihonlar, yangisidan */
  exams: { examId: string; month: string; group: string; percent: number | null; absent: boolean }[];
  /** yo'nalish testining oxirgi yakunlangan urinishi (har guruhda) */
  foundation: { group: string; total: number; verdict: FoundationVerdict | null; at: string | null }[];
  leaves: { id: string; reason: LeaveReason; note: string | null; group: string | null; fromCenter: boolean; at: string; by: string | null }[];
};
/** Bir oydagi darslari: kun va guruh bo'yicha, yangisidan */
export type StudentActivity = {
  date: string;
  group: GroupRef;
  attendance: AttendanceStatus | null;
  score: number | null;
  homeworks: { id: string; title: string; percent: number | null }[];
}[];
/** Umumiy qidiruv (admin): har turdan ko'pi bilan 6 ta */
export type SearchResults = {
  students: (Person & { phone: string | null; photoPath: string | null; status: StudentStatus | null; groups: string[] })[];
  groups: (GroupRef & { course: string | null; teacher: string | null; active: boolean })[];
  teachers: (Person & { photoPath: string | null; isAssistant: boolean })[];
  leads: (Person & { phone: string })[];
};
type MoneyLine = { charged: number; paid: number; teacherShare: number };
/** Admin: oylik hisobotlar (bitta oy; to'ldirilganlik — hozirgi holat) */
export type MonthReport = {
  month: string;
  /** solishtirilgan oldingi davr tushumi (joriy oyda — oldingi oyning shu kunigacha) */
  prevPaid: number;
  /** tushumi kattasidan; kursi yo'q yoki guruhi o'chirilgani — name null */
  courses: (MoneyLine & { name: string | null; groups: (MoneyLine & { id: string | null; name: string })[] })[];
  /** oy hisoblanganmi (hisoblanmagan bo'lsa chegirma ham yo'q) */
  chargesReady: boolean;
  /** chegirma tufayli olinmagan summa, kattasidan */
  discounts: { student: Person; group: string; percent: number; amount: number }[];
  /** hozirgi faol guruhlar, bo'sh joyi ko'pidan; xonasi yo'q — capacity null */
  fill: { group: GroupRef; course: string | null; teacher: string | null; students: number; capacity: number | null; price: number }[];
  /** asosiy ustozlar, reytingi yuqorisidan */
  teachers: {
    teacher: Person;
    score: number | null;
    rank: number | null;
    groups: number;
    students: number;
    lost: number;
    /** 0..1 */
    attendance: number | null;
    /** 1..5 */
    grade: number | null;
    /** 0..100 */
    homework: number | null;
    exam: number | null;
    paid: number;
    share: number;
  }[];
};
export type LeftShare = { id: string; name: string; count: number; staying: number };
export type LeftReport = {
  /** ketgan va hozir faol guruhda bo'lmaganlar; finished — kursni tugatganlar (lost ichida emas) */
  lost: number;
  fromCenter: number;
  finished: number;
  reasons: { reason: LeaveReason; count: number }[];
  /** hozir o'qiyotganlar (markaz bo'yicha) */
  staying: number;
  /** count — ketgan, staying — hozir o'qiyotgan */
  courses: LeftShare[];
  teachers: LeftShare[];
  /** TENURES oraliqlari bo'yicha ketganlar soni */
  tenure: number[];
  /** yangidan eskiga, ko'pi bilan 200; days — birinchi guruhiga qo'shilganidan ketguncha */
  rows: { days: number | null;  id: string; student: Person & { phone: string | null }; groups: string[]; fromCenter: boolean; reason: LeaveReason; note: string | null; at: string; by: string | null }[];
};

export type StudentFinance = {
  student: Person & { phone: string };
  charged: number;
  paid: number;
  balance: number;
  charges: ChargeRow[];
  payments: PaymentRow[];
  excused: ExcusedRow[];
};

export type ExcusedRow = Voidable & {
  id: string;
  date: string;
  reason: string;
  group: { id: string; name: string } | null;
  creditCharge: { amount: number; voidedAt: string | null } | null;
};

export type SalaryRow = {
  teacher: Person;
  percent: number;
  /** shu oy to'lovlaridan */
  fromPayments: number;
  accrued: number;
  bonuses: number;
  fines: number;
  /** accrued + bonuses − fines */
  total: number;
  paid: number;
  remaining: number;
  payouts: PayoutRow[];
  adjustments: AdjustmentRow[];
};

export type FinanceSummary = {
  month: string;
  income: number;
  charged: number;
  expenses: number;
  payouts: number;
  profit: number;
  totalDebt: number;
  debtorsCount: number;
  byMethod: Partial<Record<PaymentMethod, number>>;
  byCategory: Record<ExpenseCategory, number>;
  trend: { month: string; income: number; outflow: number }[];
};

// ---------- Davomat va coin ----------
export type AttendanceDay = {
  date: string;
  isLessonDay: boolean;
  students: { student: Person; status: AttendanceStatus | null; source: 'MANUAL' | 'FACE' | 'GEO' | null }[];
};

export type AttendanceMonth = {
  month: string;
  dates: string[];
  students: { student: Person; marks: Record<string, AttendanceStatus> }[];
};

export type CoinRule = { id: string; name: string; kind: CoinRuleKind; amount: number; minPercent: number | null; isActive: boolean };

export type CoinTx = {
  id: string;
  amount: number;
  kind: CoinTxKind;
  reason: string;
  createdAt: string;
  voidedAt: string | null;
  voidReason: string | null;
  student?: Person;
  actor: Person | null;
};

/** Qarz sababli cheklov: coin yozilmaydi / do'kon yopiq */
export type MyCoins = { balance: number; coinBlocked: boolean; shopBlocked: boolean };
export type CoinSettings = { coinBlockDay: number | null; shopBlockDay: number | null; teacherCoins: boolean };
/** spent — do'konda sarflangan; fined — ayirilgan (jarima, tuzatish). Hammasi musbat son */
export type CoinTotals = { given: number; fined: number; spent: number };
export type CoinRatingRow = { place: number; student: Person; given: number; fined: number; total: number; balance: number };

/** blocked — qarzi bor, coin yozilmaydi (jarima yoziladi) */
export type CoinStudent = { student: Person; balance: number; blocked: boolean };
/** canGive — ustozga coin berish yopilgan bo'lsa false */
export type GroupCoins = { rules: CoinRule[]; students: CoinStudent[]; canGive: boolean };

/** skipped — qarzi borligi uchun coin yozilmaganlar */
export type AwardResult = { txIds: string[]; amount: number; skipped: Person[] };

export type ShopItem = { id: string; name: string; description: string | null; price: number; stock: number | null; isActive: boolean; imagePath: string | null };

export type ShopOrderRow = {
  id: string;
  itemName: string;
  price: number;
  status: ShopOrderStatus;
  createdAt: string;
  student?: Person;
};

// ---------- Face ID ----------
export type FaceDevice = {
  id: string;
  name: string;
  location: string | null;
  host: string | null;
  isapiUser: string | null;
  hasPassword: boolean;
  model: string | null;
  firmware: string | null;
  isActive: boolean;
  lastSeenAt: string | null;
};
export type FaceEventResult = 'MARKED' | 'ALREADY' | 'NO_LESSON' | 'UNKNOWN';
export type FaceEventRow = {
  id: string;
  personId: string;
  occurredAt: string;
  result: FaceEventResult;
  groups: string[];
  simulated: boolean;
  device: { name: string } | null;
  student: Person | null;
};
export type StudentFace = {
  photoPath: string | null;
  enrollments: { status: 'PENDING' | 'SYNCED' | 'FAILED'; error: string | null; updatedAt: string; device: { id: string; name: string } }[];
};

// ---------- Ustoz ilovasi ----------
export type GradeDay = { date: string; students: { student: Person; score: number | null }[] };

/** O'quvchining o'z baholari (oy bo'yicha); percent null — hali tekshirilmagan */
export type MyScores = {
  grades: { date: string; score: number }[];
  homeworks: { id: string; date: string; title: string; percent: number | null }[];
};

/** Ustoz: o'quvchining oylik o'rtachalari (baho 1–5, uy vazifasi foizi) */
export type GroupScoreRow = { student: Person; grade: number | null; grades: number; homework: number | null; homeworks: number };

/** Ustoz: baholanmagan topshiriqlari bor vazifa */
export type ToGradeRow = { id: string; title: string; groupId: string; groupName: string; count: number };

/** O'quvchi bosh sahifasi: qilinadigan vazifalar va oxirgi baholar */
export type StudentTodo = {
  /** checkDate — darsda tekshiriladigan vazifa kuni; aks holda platformada topshiriladi (dueAt) */
  tasks: { id: string; title: string; groupId: string; groupName: string; dueAt: string | null; checkDate: string | null }[];
  grades: { groupId: string; groupName: string; date: string; score: number }[];
};

export type HomeworkDay = {
  date: string;
  students: Person[];
  homeworks: { id: string; title: string; description: string | null; results: Record<string, number> }[];
};

export type LeaderboardRow = { student: Person; avgGrade: number | null; coins: number };

export type TeacherRating = { score: number | null; rank: number | null; total: number };

export type TeacherHome = {
  user: Person;
  avatarPath: string | null;
  todayLessons: number;
  rating: TeacherRating;
  salary: { month: string; total: number };
  unreadChats: number;
  groups: (GroupRow & { slots: SlotRow[]; isToday: boolean })[];
};

export type TeacherStudentRow = {
  student: Person & { phone: string; photoPath?: string | null };
  groups: { id: string; name: string }[];
  balance: number;
};

export type AdjustmentRow = {
  id: string;
  teacherName: string;
  month: string;
  kind: 'BONUS' | 'FINE';
  amount: number;
  reason: string;
  createdAt: string;
  voidedAt: string | null;
  voidReason: string | null;
};

export type ChatListItem = {
  id: string;
  /** COURSE — kurs chati (shu kursdagi barcha guruhlar) */
  kind: 'DIRECT' | 'GROUP' | 'COURSE';
  /** GROUP — guruh id */
  groupId: string | null;
  title: string;
  subtitle: string | null;
  /** read — DIRECT'da ikkinchi tomon o'qigan (mening xabarim) */
  lastMessage: { text: string; createdAt: string; mine: boolean; read: boolean } | null;
  unread: number;
  /** ustoz/admin uchun DIRECT suhbatdagi o'quvchi telefoni (qo'ng'iroq) */
  phone: string | null;
};

/** receipt — faqat mening xabarlarimda: nechta qabul qiluvchi o'qidi (DIRECT'da total 1) */
export type ChatReceipt = { readCount: number; total: number; readers: string[] };
export type ChatMessageRow = {
  id: string;
  text: string;
  createdAt: string;
  sender: Person | null;
  mine: boolean;
  receipt?: ChatReceipt;
  /** admin e'loni (bir nechta guruhga bitta id) */
  announcementId: string | null;
  /** media havola — har so'rovda yangi token, birinchisini saqlab turing */
  imagePath: string | null;
};

export type ChatContacts = {
  staff: (Person & { role: Role })[];
  students: Person[];
  groups: { id: string; name: string; chatId: string | null }[];
};

export type MyProfile = {
  user: AuthUser;
  avatarPath: string | null;
  birthDate: string | null;
  telegram: string | null;
  instagram: string | null;
};

// ---------- Bildirishnomalar ----------
/** Xodimga berilgan vazifa. dueDate — "YYYY-MM-DD" */
export type StaffTaskRow = {
  id: string;
  title: string;
  note: string | null;
  dueDate: string;
  doneAt: string | null;
  assignee: Person;
  createdBy: Person | null;
};
export type NotificationData = { screen: 'chat' | 'group' | 'salary' | 'coins' | 'orders' | 'finance' | 'exam' | 'foundation' | 'leads' | 'tasks'; id?: string; /** web: guruh sahifasida ochiladigan bo'lim */ tab?: 'grades' | 'plan' };
export type NotificationRow = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  data: NotificationData | null;
  readAt: string | null;
  createdAt: string;
};
export type NotificationList = Paginated<NotificationRow> & { unread: number };

// ---------- Oylik imtihon ----------
export type ExamQuestionRow = {
  id: string;
  position: number;
  content: unknown;
  text: string;
  /** kurs rejasidagi mavzu (o'tilgan mavzulardan tuzilgan bo'lsa) */
  topic: string | null;
  imageFileId: string | null;
  imagePath: string | null;
  options: { id: string; content: unknown; text: string; isCorrect?: boolean }[];
};

/** Imtihon uchun tanlanadigan o'tilgan mavzu (guruh rejasi bo'yicha) */
export type ExamPlanTopic = { id: string; title: string; kind: 'plan' | 'extra' | 'unit'; dates: string[]; terms: number; hasContent: boolean; inMonth: boolean };
export type ExamGenerateResult = { exam: ExamDetail; added: number; skippedTopics: string[] };

export type ExamCriterionRow = { id: string; name: string; description: string | null; maxPoints: number };

export type ExamSummary = {
  id: string;
  month: string;
  kind: ExamKind;
  status: ExamStatus;
  title: string | null;
  startsAt: string | null;
  endsAt: string | null;
  group: { id: string; name: string; course: { name: string } | null; teacher: Person | null };
};

export type ExamDetail = ExamSummary & {
  testWeight: number;
  projectTask: string | null;
  figmaUrl: string | null;
  aiReview: boolean;
  maxZipMb: number;
  offlineScale: number | null;
  mockupFile: FileMeta | null;
  referenceFile: FileMeta | null;
  starterFile: FileMeta | null;
  questions: ExamQuestionRow[];
  criteria: ExamCriterionRow[];
  aiEnabled: boolean;
  limit: { min: number; max: number | null };
  editable: boolean;
};

export type AiReview = {
  criteria: { criterionId: string; score: number; comment: string }[];
  mockupMatch: string;
  summary: string;
  strengths: string[];
  weaknesses: string[];
};

export type ExamStudentRow = {
  student: Person;
  attempt: { finished: boolean; finishReason: FinishReason | null; score: number | null; leaves: number; points: number | null } | null;
  submission: {
    id: string;
    submittedAt: string;
    /** havola orqali topshirilgan (zip yo'q) */
    url: string | null;
    aiStatus: 'NONE' | 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED';
    aiResult: AiReview | null;
    aiTruncated: boolean;
    teacherScores: Record<string, number> | null;
    teacherComment: string | null;
    approvedAt: string | null;
    score: number | null;
  } | null;
  result: { testPercent: number | null; projectPercent: number | null; finalPercent: number | null; absent: boolean } | null;
  /** `used` — necha marta qayta ochilgan */
  retake: { eligible: boolean; reason?: string; basis?: 'VIOLATION' | 'ABSENT'; openRetakeId: string | null; used: number };
};

export type ExamResults = { exam: ExamDetail; students: ExamStudentRow[] };

export type MonthControlRow = ExamSummary & {
  participants: number;
  rosterSize: number;
  average: number | null;
  unapproved: number;
  overdue: boolean;
};

/** O'quvchi yechish ekrani: to'g'ri javoblar yo'q */
export type StudentExamView = {
  id: string;
  title: string | null;
  kind: ExamKind;
  status: ExamStatus;
  group: { name: string };
  startsAt: string | null;
  endsAt: string | null;
  /** shu o'quvchi uchun amaldagi tugash vaqti (qayta topshirishda — o'sha oyna) */
  deadline: string | null;
  serverNow: string;
  canAnswer: boolean;
  attempt: { finished: boolean; finishReason: FinishReason | null; score: number | null; leaves: number } | null;
  questions: { id: string; content: unknown; text: string; imagePath: string | null; options: { id: string; content: unknown; text: string }[] }[];
  answers: Record<string, string>;
  project: {
    task: string | null;
    figmaUrl: string | null;
    mockupPath: string | null;
    starterPath: string | null;
    maxZipMb: number;
    /** fileName — zip nomi yoki havola */
    submission: { submittedAt: string; fileName: string; url: string | null } | null;
    canUpload: boolean;
  } | null;
  result: { testPercent: number | null; projectPercent: number | null; finalPercent: number | null; criteria: { name: string; maxPoints: number; score: number | null; comment: string | null }[]; teacherComment: string | null } | null;
  review: { open: boolean; questions?: { id: string; selectedOptionId: string | null; isCorrect: boolean }[] };
};

export type AiCostRow = { month: string; kind: 'EXAM_PROJECT' | 'HOMEWORK'; calls: number; inputTokens: number; outputTokens: number; costUsd: number };

// ---------- Kurs rejasi ----------
export type PlanLessonRow = {
  id: string;
  month: number;
  position: number;
  title: string;
  content: string;
  terms: { term: string; definition: string }[];
  updatedAt: string;
};
/** Darsning og'ir qismi: guruh rejasida faqat dars ochilganda yuklanadi */
export type PlanLessonText = Pick<PlanLessonRow, 'content' | 'terms'>;
/** edits — shu darsni o'z guruhi uchun o'zgartirgan guruhlar soni */
export type CoursePlanLesson = PlanLessonRow & { edits: number };
/** ownPlanGroups — kursda reja yo'q paytida o'z rejasini tuzgan faol guruhlar nomi */
export type CoursePlan = { course: { id: string; name: string; type: string }; lessons: CoursePlanLesson[]; aiEnabled: boolean; ownPlanGroups: string[] };
/** AI boyitgan konspekt (hali saqlanmagan) */
export type EnrichedLesson = PlanLessonText;
export type PlanReportRow = {
  date: string;
  itemId: string;
  itemTitle: string;
  status: 'DONE' | 'PARTIAL';
  note: string;
  leftover: string;
  advice: string | null;
  authorName: string | null;
  updatedAt: string;
};
/** Konspekt va terminlarsiz: `GET /groups/:gid/plan/:itemId` (PlanLessonText) */
export type GroupPlanItem = Omit<PlanLessonRow, keyof PlanLessonText> & {
  /** extra — ustozning shu guruh uchun qo'shimcha darsi */
  kind: 'plan' | 'extra';
  afterLessonId: string | null;
  /** birinchi dars kuni; davom etgan mavzuda `dates` bir nechta */
  date: string | null;
  dates: string[];
  /** partial — boshlangan, keyingi darsda davom etadi */
  state: 'done' | 'today' | 'partial' | 'upcoming';
  /** faqat staff'ga */
  reports: PlanReportRow[];
  /** oldingi darsdan qolgan qism (oxirgi PARTIAL hisobot) */
  carry: string | null;
  /** ustoz kurs rejasidagi darsni shu guruh uchun o'zgartirgan (faqat staff'ga) */
  edited: boolean;
  /** o'tilgan darsning videosi: ustoz darsdan keyin yuklaydi, faqat shu guruh ko'radi */
  videoFile: FileMeta | null;
};
export type GroupPlan = {
  course: { id: string; name: string } | null;
  hasSchedule: boolean;
  aiEnabled: boolean;
  total: number;
  done: number;
  /** o'quvchiga faqat o'tilgan va bugungi darslar keladi */
  items: GroupPlanItem[];
  /** «Hozir shu mavzudamiz» bosilsa mavzu tushadigan dars kuni (faqat staff'ga; dars kuni qolmagan bo'lsa null) */
  nextDate: string | null;
  /** oxirgi «Hozir shu mavzudamiz» belgisi qo'yilgan dars (faqat staff'ga) */
  pinnedId: string | null;
};
export type TodayTopic = { groupId: string; groupName: string; courseName: string | null; date: string; lesson: (GroupPlanItem & Pick<PlanLessonText, 'terms'>) | null; next: GroupPlanItem | null };
/** Shu mavzuga ustozning boshqa guruhida yuklangan video */
export type LessonVideoSource = FileMeta & { groups: string[]; uploadedAt: string };
export type HolidayRow = { date: string; title: string };
export type PlanMonitorRow = {
  groupId: string;
  groupName: string;
  courseName: string;
  teacherName: string | null;
  total: number;
  done: number;
  /** davom etayotgan (qisman o'tilgan) mavzular */
  partial: number;
  extras: number;
  reports: number;
  lastReport: string | null;
  todayTitle: string | null;
};
export type PlanActivity = {
  kind: 'report' | 'extra' | 'edit';
  at: string;
  groupId: string;
  groupName: string;
  authorName: string | null;
  title: string;
  status: 'DONE' | 'PARTIAL' | null;
  text: string;
};
export type PlanMonitor = { groups: PlanMonitorRow[]; activity: PlanActivity[] };

/** Ustoz uchun: kim ko'rdi (dars/vazifa bo'yicha) */
export type ContentViews = { students: (Person & { phone: string })[]; items: Record<string, { studentId: string; at: string }[]> };

// ---------- Foundation yo'nalish testi ----------
export type FoundationResult = {
  number: number;
  literacy: number | null;
  programming: number | null;
  cyber: number | null;
  total: number | null;
  verdict: FoundationVerdict | null;
  tracks: FoundationTrack[];
  finishReason: FinishReason | null;
  finishedAt: string | null;
};
export type FoundationWindow = { startsAt: string; endsAt: string; durationMin: number };
export type FoundationQuestionView = {
  id: string;
  section: FoundationSection;
  content: unknown;
  text: string;
  imagePath: string | null;
  options: { id: string; content: unknown; text: string }[];
};
export type FoundationStudentView = {
  serverNow: string;
  exam: FoundationWindow | null;
  canStart?: { ok: true; number: 1 | 2 } | { ok: false; reason: 'notOpen' | 'closed' | 'inProgress' | 'passed' | 'used' | 'wait' | 'violation'; at: string | null };
  attempts?: FoundationResult[];
  result?: FoundationResult | null;
  current?: { number: number; deadline: string; leaves: number; maxLeaves: number; answers: Record<string, string>; questions: FoundationQuestionView[] } | null;
};
export type FoundationStaffView = {
  exam: (FoundationWindow & { id: string }) | null;
  /** kurs rejasi bo'yicha: o'tilgan darslar (12 tagacha), 12-dars kuni (jadval bo'yicha) */
  lessons: { have: number; done: number; at: string | null };
  students: { student: { id: string; firstName: string; lastName: string }; attempts: number; inProgress: boolean; result: FoundationResult | null; /** qoidabuzarlik bilan yopilgan: necha marta qayta ochilgan, qolgan vaqt */ reopen: { used: number; leftMs: number } | null }[];
};
export type FoundationBankQuestion = {
  id: string;
  courseId: string;
  section: FoundationSection;
  content: unknown;
  text: string;
  options: { id: string; content: unknown; text: string; isCorrect: boolean }[];
  imageFileId: string | null;
  imagePath: string | null;
  createdAt: string;
};
export type FoundationBank = {
  counts: Record<FoundationSection, number>;
  need: Record<FoundationSection, number>;
  recommended: Record<FoundationSection, number>;
  items: FoundationBankQuestion[];
};
export type FoundationOverviewRow = {
  id: string;
  name: string;
  status: GroupStatus;
  course: { id: string; name: string } | null;
  teacher: { id: string; firstName: string; lastName: string } | null;
  students: number;
  exam: { startsAt: string; endsAt: string } | null;
  taken: number;
  passed: number;
  conditional: number;
  failed: number;
  programming: number;
  cyber: number;
};

/** Admin: o'quvchining ota-ona Telegram bog'lanishlari */
export type StudentParents = {
  links: {
    id: string;
    via: 'CONTACT' | 'CODE';
    createdAt: string;
    chat: { firstName: string | null; username: string | null; phone: string | null; blockedAt: string | null };
  }[];
  activeCodeUntil: string | null;
  botEnabled: boolean;
  botUsername: string | null;
};
export type ParentCodeIssued = { code: string; expiresAt: string; link: string | null };

/** Admin: ustoz intizomi (oy) */
export type TeacherDiscipline = {
  teacherId: string | null;
  name: string;
  lessons: number;
  pending: number;
  counts: Record<import('./utils/discipline').PendingKind, number>;
  items: import('./utils/discipline').PendingLesson[];
};
export type DisciplineReport = { month: string; teachers: TeacherDiscipline[] };
export type TeacherPending = { items: (import('./utils/discipline').PendingLesson & { editable: boolean })[]; editWindowDays: number };

export interface CheckInRow {
  id: string;
  kind: import('./utils/geo').CheckKind;
  at: string;
  distanceM: number;
  accuracyM: number;
  lateMinutes: number | null;
  groups: string[];
}

export interface MyCheckIns {
  enabled: boolean;
  /** Bugungi oxirgi holat («keldim» yoki Face ID — IN). null — bugun belgilanmagan */
  last: { kind: import('./utils/geo').CheckKind; at: string; via: 'GEO' | 'FACE'; lateMinutes: number | null } | null;
}

/** Ochiq: kirish sahifasidagi yordam havolasi */
export interface SupportInfo {
  telegram: string | null;
}

/** Hayitlarning birinchi kuni, "YYYY-MM-DD" */
export interface HayitDates {
  ramazon: string | null;
  qurbon: string | null;
}
/** Bugungi bayram bezagi */
export interface FestivalToday {
  id: FestivalId | null;
  /** direktor o'zgartirgan matn; null — standart (`uz.festival`) */
  message: FestivalMessage | null;
}
/** Faqat o'zgartirilgan matnlar */
export type FestivalMessages = Partial<Record<FestivalId, FestivalMessage>>;

export interface BranchSettingsDto {
  latitude: number | null;
  longitude: number | null;
  radiusM: number;
  teacherLateMinutes: number | null;
}

export interface AdminCheckIn extends CheckInRow {
  user: { id: string; firstName: string; lastName: string; role: Role };
}

/** Haftalik AI so'rovlari; limit null — cheklanmagan */
export interface AiQuota {
  limit: number | null;
  used: number;
  resetsAt: string;
}

export interface AiLimits {
  teacher: number | null;
  student: number | null;
  resetsAt: string;
  /** own — shaxsiy istisno (null — rol standarti) */
  users: { id: string; role: Role; firstName: string; lastName: string; own: number | null; used: number }[];
}

/** Admin «Parollar» sahifasi; parolning o'zi alohida so'rovda (`/admin/passwords/reveal`) */
export interface PasswordList {
  /** shifrlash kaliti o'rnatilgan */
  ready: boolean;
  items: {
    id: string;
    role: Role;
    firstName: string;
    lastName: string;
    login: string;
    isActive: boolean;
    groups: { id: string; name: string }[];
    saved: boolean;
  }[];
}

export interface GradeLogRow {
  id: string;
  at: string;
  kind: 'GRADE' | 'HOMEWORK';
  actor: { firstName: string; lastName: string; role: Role } | null;
  student: { id: string; firstName: string; lastName: string } | null;
  group: { id: string; name: string } | null;
  /** dars kuni yoki vazifa nomi */
  date: string | null;
  title: string | null;
  from: number | null;
  to: number | null;
}
