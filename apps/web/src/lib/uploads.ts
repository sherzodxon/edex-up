'use client';

/**
 * Ketayotgan yuklashlar — sahifa va tab almashsa ham yo'qolmaydi (holat komponentda emas, shu yerda).
 * Kalit — endpoint: tugma qayta ochilganda foizni shu yerdan oladi, ikkinchi yuklash boshlanmaydi.
 */
import { useSyncExternalStore } from 'react';
import { uploadFile } from './api';

export type Upload = { endpoint: string; name: string; pct: number; /** katta fayl: hamma sahifada ko'rinadigan karta */ background: boolean };

let uploads: Upload[] = [];
const listeners = new Set<() => void>();
const set = (next: Upload[]) => {
  uploads = next;
  listeners.forEach((l) => l());
};
const NONE: Upload[] = [];

export const useUploads = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => uploads,
    () => NONE,
  );

export async function startUpload(endpoint: string, file: File, background: boolean): Promise<unknown> {
  set([...uploads, { endpoint, name: file.name, pct: 0, background }]);
  try {
    return await uploadFile(endpoint, file, (pct) => set(uploads.map((u) => (u.endpoint === endpoint ? { ...u, pct } : u))));
  } finally {
    set(uploads.filter((u) => u.endpoint !== endpoint));
  }
}
