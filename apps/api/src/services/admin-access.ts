/** Admin panel ruxsatlari: qaysi endpoint qaysi bo'lim ruxsati bilan ochiladi. Yangi /admin route shu jadvalga qo'shiladi (route-guard testi tekshiradi). */
import type { Prisma } from '@edex/db';
import type { AdminPermission as P } from '@edex/shared';

/** ruxsatlardan bittasi yetadi | DIRECTOR — faqat direktor | ANY — har bir admin */
export type AdminRule = P[] | 'DIRECTOR' | 'ANY';

/**
 * [metodlar, yo'l, ruxsat]. `W` — GET'dan boshqasi, `*` — hammasi; `:x` — bitta bo'lak, oxiridagi `/**` — o'zi va hamma ichki yo'llar.
 * Birinchi mos kelgani olinadi. `/**` dan oldin faqat undan YUMSHOQROQ istisno yozilsin; ichida qattiqroq yo'l bo'lsa — hammasi aniq yozilsin.
 */
const RULES: [string, string, AdminRule][] = [
  ['GET', '/search', 'ANY'], // natija ruxsat bo'yicha kesiladi
  ['GET', '/stats', ['REPORTS']],
  ['GET', '/stats/people', ['REPORTS']],
  ['W', '/reports/plan/:month', 'DIRECTOR'],
  ['GET', '/reports/**', ['REPORTS']],

  // kimning paroli ekanini handler tekshiradi (o'quvchi — STUDENTS, ustoz — TEACHERS, admin — direktor)
  ['POST', '/users/:id/reset-password', ['STUDENTS', 'TEACHERS']],
  ['POST', '/users/reset-passwords', ['STUDENTS', 'TEACHERS']],
  ['*', '/passwords/**', 'DIRECTOR'],
  ['*', '/staff/**', 'DIRECTOR'],
  ['*', '/ai-limits/**', 'DIRECTOR'],
  ['PUT', '/branch', 'DIRECTOR'],
  ['PUT', '/support', 'DIRECTOR'],
  ['*', '/hayit', 'DIRECTOR'],
  ['*', '/festivals/**', 'DIRECTOR'],

  // formalardagi tanlovlar uchun ro'yxat boshqa bo'limlarga ham kerak
  ['GET', '/students', ['STUDENTS', 'STUDY', 'PAYMENTS', 'FINANCE', 'COINS', 'FACE']],
  ['GET', '/students/:id', ['STUDENTS', 'PAYMENTS', 'FINANCE']],
  ['GET', '/students/:id/overview', ['STUDENTS', 'PAYMENTS', 'FINANCE']],
  ['GET', '/students/:id/activity', ['STUDENTS', 'PAYMENTS', 'FINANCE']],
  ['*', '/students/:id/contacts', ['STUDENTS', 'PAYMENTS', 'FINANCE']],
  ['POST', '/students/:id/leave', ['STUDENTS', 'STUDY']],
  ['*', '/students/**', ['STUDENTS']],
  ['*', '/retention/**', ['STUDENTS']],

  ['GET', '/leads/staff', ['LEADS', 'TASKS']],
  ['*', '/leads/**', ['LEADS']],
  ['*', '/tasks/**', ['TASKS']],

  ['GET', '/teachers', ['TEACHERS', 'STUDY']], // foizi faqat TEACHERS'ga ko'rinadi
  ['*', '/teachers/**', ['TEACHERS']],
  ['GET', '/courses', ['STUDY', 'LEADS']],
  ['*', '/courses/**', ['STUDY']],
  ['*', '/rooms/**', ['STUDY']],
  ['PATCH', '/groups/:id/students/:studentId', ['FINANCE']], // chegirma va ustoz ulushi
  ['GET', '/groups', ['STUDY', 'STUDENTS']],
  ['GET', '/groups/:id', ['STUDY']],
  ['POST', '/groups', ['STUDY']],
  ['PATCH', '/groups/:id', ['STUDY']],
  ['DELETE', '/groups/:id', ['STUDY']],
  ['POST', '/groups/:id/students', ['STUDY']],
  ['*', '/groups/:id/import/**', 'DIRECTOR'], // akkaunt, parol, qarz va coin birga
  ['POST', '/groups/:id/freeze', ['STUDY']],
  ['POST', '/groups/:id/unfreeze', ['STUDY']],
  ['POST', '/groups/:id/students/activate', ['STUDY']],
  ['POST', '/groups/:id/students/freeze', ['STUDY']],
  ['*', '/schedule/**', ['STUDY']],
  ['*', '/plan-lessons/**', ['STUDY']],
  ['*', '/plan/**', ['STUDY']],
  ['*', '/holidays/**', ['STUDY']],
  ['GET', '/discipline', ['STUDY']],
  ['GET', '/grade-log', ['STUDY']],
  ['GET', '/branch', ['STUDY']],
  ['GET', '/checkins', ['STUDY']],

  ['GET', '/finance/payments', ['PAYMENTS', 'FINANCE']],
  ['POST', '/finance/payments', ['PAYMENTS', 'FINANCE']],
  ['GET', '/finance/payments/:id/receipt', ['PAYMENTS', 'FINANCE']],
  ['GET', '/finance/charges', ['PAYMENTS', 'FINANCE']],
  ['POST', '/finance/charges', ['PAYMENTS', 'FINANCE']],
  ['POST', '/finance/charges/generate', ['PAYMENTS', 'FINANCE']],
  ['GET', '/finance/groups/:id', ['PAYMENTS', 'FINANCE']], // ustoz ulushi faqat FINANCE'ga
  ['GET', '/finance/debtors', ['PAYMENTS', 'FINANCE']],
  ['GET', '/finance/students/:id', ['PAYMENTS', 'FINANCE', 'STUDENTS']],
  // qolgani (bekor qilish, sababli kun, xarajat, oylik, umumiy hisobot): pulni kamaytiradi yoki sir
  ['*', '/finance/**', ['FINANCE']],

  ['*', '/coins/**', ['COINS']],
  ['*', '/face/students/:id', ['FACE', 'STUDENTS']],
  ['*', '/face/students/:id/photo', ['FACE', 'STUDENTS']],
  ['*', '/face/**', ['FACE']],

  ['GET', '/exams/ai-costs', 'DIRECTOR'],
  ['*', '/exams/limits', 'DIRECTOR'],
  ['*', '/exams/limits/rules', 'DIRECTOR'],
  ['*', '/exams/limits/rules/:rid', 'DIRECTOR'],
  ['GET', '/exams', ['EXAMS']],
  ['GET', '/exams/export', ['EXAMS']],
  ['GET', '/exams/:id/results', ['EXAMS']],
  ['GET', '/exams/:id/export', ['EXAMS']],
  ['POST', '/exams/:id/retakes', ['EXAMS']],
  ['DELETE', '/exams/:id/retakes/:rid', ['EXAMS']],
];

const compiled = RULES.map(([method, path, rule]) => ({
  method,
  re: new RegExp(`^/admin${path.replace('/**', '(?:/.*)?').replace(/:\w+/g, '[^/]+')}$`),
  rule,
}));

/** Express kabi: registr va oxiridagi `/` farq qilmaydi, HEAD — GET. null — jadvalda yo'q. */
export function adminRule(method: string, path: string): AdminRule | null {
  const m = method === 'HEAD' ? 'GET' : method;
  const p = path.toLowerCase().replace(/\/$/, '');
  return compiled.find((r) => (r.method === '*' || r.method === m || (r.method === 'W' && m !== 'GET')) && r.re.test(p))?.rule ?? null;
}

/** Shu ruxsatli adminlar (bildirishnoma, chat) */
export const adminsWith = (p: P): Prisma.UserWhereInput => ({
  role: 'ADMIN',
  isActive: true,
  adminProfile: { OR: [{ position: 'DIRECTOR' }, { permissions: { has: p } }] },
});
