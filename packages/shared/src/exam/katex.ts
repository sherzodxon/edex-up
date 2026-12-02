import katex from 'katex';
import { KATEX_MACROS } from './content';

/** Hamma joyda (ustoz ko'rinishi, o'quvchi, server tekshiruvi) aynan shu sozlamalar ishlatiladi. */
export function renderLatex(latex: string, opts: { throwOnError?: boolean; display?: boolean; big?: boolean; output?: 'htmlAndMathml' | 'mathml' } = {}) {
  // big: kasr va ildizlar matn ichida ham to'liq o'lchamda (o'qish oson)
  return katex.renderToString(opts.big ? `\\displaystyle ${latex}` : latex, {
    throwOnError: opts.throwOnError ?? false,
    displayMode: opts.display ?? false,
    macros: { ...KATEX_MACROS },
    strict: 'ignore',
    trust: false,
    maxSize: 20,
    // mathml — mobil WebView uchun (CSS va shriftsiz ishlaydi)
    output: opts.output ?? 'htmlAndMathml',
  });
}

export const checkLatex = (latex: string) => {
  renderLatex(latex, { throwOnError: true });
};
