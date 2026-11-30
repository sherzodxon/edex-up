/**
 * Telefon raqamni `+998XXXXXXXXX` formatiga keltiradi.
 * Qabul qiladi: "+998 90 123-45-67", "998901234567", "90 123 45 67", "(90) 1234567".
 * Noto'g'ri bo'lsa `null`.
 */
export function normalizePhone(input: string): string | null {
  if (!/^[\d\s()+-]+$/.test(input.trim())) return null;
  const digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('998')) return `+${digits}`;
  if (digits.length === 9) return `+998${digits}`;
  return null;
}

/** "+998901234567" → "+998 90 123 45 67" */
export function formatPhone(phone: string | null | undefined): string {
  const m = phone?.match(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/);
  return m ? `+998 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : (phone ?? '');
}
