const TZ = 'Asia/Tashkent';

/** Butun so'm → "800 000 so'm" */
export function formatSum(amount: number): string {
  return `${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} so'm`;
}

/** Vaqt nuqtasini (UTC) Tashkent bo'yicha "DD.MM.YYYY" ko'rinishida */
export function formatDateTashkent(value: string | Date): string {
  return new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }).format(
    new Date(value),
  );
}

/** Faqat sana ustuni (@db.Date, UTC yarim tun) → "DD.MM.YYYY", vaqt zonasisiz */
export function formatDateOnly(value: string | Date | null | undefined): string {
  if (!value) return '';
  const [y, m, d] = new Date(value).toISOString().slice(0, 10).split('-');
  return `${d}.${m}.${y}`;
}

/** Sana ustuni → "YYYY-MM-DD" (input[type=date] uchun) */
export function toDateInput(value: string | Date | null | undefined): string {
  return value ? new Date(value).toISOString().slice(0, 10) : '';
}

/** Bugungi sana Tashkent bo'yicha, "YYYY-MM-DD" */
export function todayTashkent(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
}

/** Vaqt nuqtasi → "DD.MM.YYYY HH:mm" (Tashkent) */
export function formatDateTimeTashkent(value: string | Date): string {
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(value));
}

/** input[type=datetime-local] qiymati (Tashkent) → ISO (UTC+5 offset bilan) */
export function tashkentLocalToIso(local: string): string {
  return `${local.length === 16 ? `${local}:00` : local}+05:00`;
}

/** ISO → "YYYY-MM-DDTHH:mm" (Tashkent), datetime-local input uchun. Tashkent'da yozgi vaqt yo'q. */
export function isoToTashkentLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(new Date(iso).getTime() + 5 * 3600_000).toISOString().slice(0, 16);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
