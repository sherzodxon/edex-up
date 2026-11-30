/** Auth qoidalari — sof funksiyalar (testlanadi). */
export const MAX_FAILED_LOGINS = 5;
export const LOCK_MS = 15 * 60 * 1000;
export const STUDENT_SESSION_LIMIT = 2;

export function isLocked(lockedUntil: Date | null, now: Date) {
  return !!lockedUntil && lockedUntil > now;
}

export function lockMinutesLeft(lockedUntil: Date, now: Date) {
  return Math.max(1, Math.ceil((lockedUntil.getTime() - now.getTime()) / 60_000));
}

/** Xato paroldan keyingi holat: 5-xatoda 15 daqiqaga blok va hisoblagich nolga tushadi. */
export function afterFailedLogin(failedLoginCount: number, now: Date) {
  const next = failedLoginCount + 1;
  return next >= MAX_FAILED_LOGINS
    ? { failedLoginCount: 0, lockedUntil: new Date(now.getTime() + LOCK_MS) }
    : { failedLoginCount: next, lockedUntil: null };
}

/** Yangi sessiya qo'shilgach limitdan oshmasligi uchun bekor qilinadigan eng eski sessiyalar. */
export function sessionsToRevoke(active: { id: string; createdAt: Date }[], limit: number): string[] {
  const excess = active.length - (limit - 1);
  if (excess <= 0) return [];
  return [...active]
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .slice(0, excess)
    .map((s) => s.id);
}

/** Login maydoni telefon raqamga o'xshaydimi (aks holda username). */
export function looksLikePhone(login: string) {
  return /^[\d\s()+-]+$/.test(login.trim()) && login.replace(/\D/g, '').length >= 9;
}
