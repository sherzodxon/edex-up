import { uz } from '@edex/shared';

/** Reja uchun Markdown shablon (kurs va guruh rejasi uchun bir xil). */
export function downloadPlanTemplate() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([uz.plan.mdTemplate], { type: 'text/markdown' }));
  a.download = 'kurs-rejasi-shablon.md';
  a.click();
}
