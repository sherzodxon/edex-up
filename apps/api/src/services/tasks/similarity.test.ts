import { describe, expect, it } from 'vitest';
import { fingerprint, similarity } from './similarity';

const code = `function hisobla(narxlar) {
  // jami summani hisoblaydi
  let jami = 0;
  for (const n of narxlar) { if (n > 0) { jami += n; } }
  return jami * 1.12;
}
const natija = hisobla([100, 200, 300]);
console.log("Jami:", natija);`;

describe("ko'chirmachilik izi", () => {
  it("bir xil kod (izoh va bo'sh joy farqi bilan) — juda o'xshash", () => {
    const copy = code.replace('// jami summani hisoblaydi', '/* boshqa izoh */').replace(/ {2}/g, '    ');
    expect(similarity(fingerprint([code])!, fingerprint([copy])!)).toBeGreaterThan(0.9);
  });
  it('mustaqil yozilgan kod — kam o\'xshash', () => {
    const other = `const items = [5, 10, 15];
let total = items.reduce((s, x) => s + x, 0);
document.querySelector('#out').textContent = 'Total: ' + total;
fetch('/api/save', { method: 'POST', body: JSON.stringify({ total }) });`;
    expect(similarity(fingerprint([code])!, fingerprint([other])!)).toBeLessThan(0.2);
  });
  it("juda qisqa matn — iz yo'q", () => {
    expect(fingerprint(['salom dunyo'])).toBeNull();
  });
});
