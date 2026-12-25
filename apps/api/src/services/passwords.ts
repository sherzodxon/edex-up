import { prisma, type Prisma } from '@edex/db';
import { seal, secretBoxReady, unseal } from '../lib/secret-box';

type Db = Prisma.TransactionClient | typeof prisma;

/**
 * Admin ko'radigan joriy parollar (AES-256-GCM, kalit bazadan tashqarida). Kirish tekshiruvi bcrypt xeshida qoladi.
 * Kalit yo'q bo'lsa eski nusxa baribir o'chadi: admin eskirgan parolni ko'rmasin.
 */
export function passwordWrites(db: Db, list: { id: string; password: string }[]) {
  return [
    db.userPassword.deleteMany({ where: { userId: { in: list.map((x) => x.id) } } }),
    db.userPassword.createMany({ data: secretBoxReady() ? list.map((x) => ({ userId: x.id, sealed: seal(x.password) })) : [] }),
  ];
}

export async function savePassword(tx: Prisma.TransactionClient, id: string, password: string) {
  for (const write of passwordWrites(tx, [{ id, password }])) await write;
}

/** Kirishda: nusxasi hali yo'q eski foydalanuvchining paroli saqlanadi (bori ustidan yozilmaydi). */
export async function rememberPassword(id: string, password: string) {
  if (!secretBoxReady()) return;
  await prisma.userPassword.createMany({ data: [{ userId: id, sealed: seal(password) }], skipDuplicates: true });
}

/** Kalit almashgan bo'lsa ochilmaydi — null */
export function openPassword(sealed: string): string | null {
  try {
    return unseal(sealed);
  } catch {
    return null;
  }
}
