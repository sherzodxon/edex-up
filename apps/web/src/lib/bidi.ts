import { textDir } from '@edex/shared';

/** Foydalanuvchi matni uchun yo'nalish: arabcha gap — o'ngdan chapga, qolgani odatdagidek. */
export const textAttrs = (text: string) => (textDir(text) === 'rtl' ? { dir: 'rtl', lang: 'ar' } : { dir: 'ltr' });
