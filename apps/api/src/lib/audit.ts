import { prisma, type Prisma } from '@edex/db';

type Db = Prisma.TransactionClient | typeof prisma;

/** Har bir admin o'zgartirishi shu yerdan yoziladi. Parol hech qachon meta'ga tushmasin. */
export function audit(
  db: Db,
  actorId: string,
  action: string,
  entity: string,
  entityId: string | null,
  meta?: Prisma.InputJsonValue,
) {
  return db.auditLog.create({ data: { actorId, action, entity, entityId, meta } });
}
