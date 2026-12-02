import { describe, expect, it } from 'vitest';
import { renderLatex } from './katex';

describe('renderLatex', () => {
  it('mobil uchun faqat MathML (CSS kerak bo\'lgan HTML qismi yo\'q)', () => {
    const html = renderLatex('\\frac{1}{2}', { output: 'mathml' });
    expect(html).toContain('<math');
    expect(html).not.toContain('katex-html');
  });
  it('standart: HTML + MathML', () => {
    expect(renderLatex('x^2')).toContain('katex-html');
  });
});
