// Arabcha matn: yo'nalish (o'ngdan chapga) va ko'rinmas belgilar (sof funksiyalar).
// Aniq oraliqlar: Hermes'da `\p{Script=Arabic}` ishonchli emas.
const ARABIC = '\\u0620-\\u064a\\u066e-\\u06d3\\u06fa-\\u06ff\\u0750-\\u077f\\u08a0-\\u08c7\\ufb50-\\ufdff\\ufe70-\\ufefc';
const ARABIC_RE = new RegExp(`[${ARABIC}]`);
const LETTERS_RE = new RegExp(`[A-Za-z\\u00c0-\\u024f\\u0400-\\u04ff${ARABIC}]`, 'g');

/** Boshqa dasturdan nusxalanganda qo'shilib keladigan ko'rinmas yo'nalish belgilari */
export const stripBidi = (s: string) => s.replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');

export const hasArabic = (s: string) => ARABIC_RE.test(s);

/**
 * Arabcha harf bilan boshlanib tugasa va arabchasi ko'proq bo'lsa — o'ngdan chapga. Faqat birinchisiga qaralmaydi (brauzerning `dir="auto"`i kabi):
 * aks holda «كتاب» tarjimasi qaysi? degan o'zbekcha savol teskari chiqadi.
 */
export function textDir(s: string): 'rtl' | 'ltr' {
  if (!hasArabic(s)) return 'ltr';
  const letters = s.match(LETTERS_RE)!;
  const arabic = letters.filter(hasArabic).length;
  return hasArabic(letters[0]) && hasArabic(letters[letters.length - 1]) && arabic * 2 > letters.length ? 'rtl' : 'ltr';
}

/** Ilovalar uchun: telefon yo'nalishni birinchi harfdan oladi — har arabchali qatorga aniq yo'nalish belgisi qo'yiladi. Faqat ko'rsatishda. */
export const bidi = (text: string) =>
  hasArabic(text)
    ? text
        .split('\n')
        .map((l) => (hasArabic(l) ? (textDir(l) === 'rtl' ? '\u200f' : '\u200e') + l : l))
        .join('\n')
    : text;

// harflardan tashqari harakat, raqam va tinish belgilari ham
const RUN = '[\\u0600-\\u06ff\\u0750-\\u077f\\u0870-\\u08ff\\ufb50-\\ufdff\\ufe70-\\ufefc]+';
const PARTS_RE = new RegExp(`(${RUN}(?:\\s+${RUN})*)`);
/** Matnni arabcha va boshqa bo'laklarga ajratadi (ilovada arabcha bo'lak alohida shriftda) */
export const arabicParts = (s: string) => s.split(PARTS_RE).filter(Boolean);
