/** Sahifadagi `#print-sheet`ni chop etadi (globals.css). Brauzer PDF nomini sahifa sarlavhasidan oladi. */
export function printSheet(name: string) {
  const old = document.title;
  document.title = name.replace(/[:/\\]/g, '');
  window.addEventListener('afterprint', () => (document.title = old), { once: true });
  window.print();
}
