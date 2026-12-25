import { prisma, type Prisma, type Role } from '@edex/db';
import { uz, type StudentStatus } from '@edex/shared';
import { audit } from '../lib/audit';
import { dateOrNull, HttpError, notFound } from '../lib/http';
import { studentSelect } from '../lib/selects';
import { signMedia } from '../lib/tokens';
import { savePassword } from './passwords';

/** STUDENT → phone majburiy, ADMIN/TEACHER → username majburiy. */
export function assertIdentity(role: Role, d: { username?: string | null; phone?: string | null }) {
  if (role === 'STUDENT' && !d.phone) throw new HttpError(400, uz.errors.phoneRequired);
  if (role !== 'STUDENT' && !d.username) throw new HttpError(400, uz.errors.usernameRequired);
}

export async function assertUserRole(id: string, role: Role, error: () => Error = notFound) {
  const u = await prisma.user.findFirst({ where: { id, role }, select: { id: true } });
  if (!u) throw error();
}

export function revokeAllSessions(db: Prisma.TransactionClient, userId: string) {
  return db.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

/** Ro'yxat qatoridagi rasm: profil rasmi, bo'lmasa (o'quvchida) yuz rasmi. Fayl id'lari javobga chiqmaydi. */
export function withPhoto<T extends { avatarFileId: string | null; studentProfile?: { facePhotoId: string | null } | null }>(u: T, viewerId: string) {
  const { avatarFileId, ...rest } = u;
  const fid = avatarFileId ?? u.studentProfile?.facePhotoId ?? null;
  const out = { ...rest, photoPath: fid ? `/media/${signMedia({ fid, uid: viewerId }, 6 * 3600)}` : null };
  if (out.studentProfile) {
    const { facePhotoId: _f, ...profile } = out.studentProfile;
    return { ...out, studentProfile: profile };
  }
  return out;
}

type NewStudent = {
  firstName: string;
  lastName: string;
  phone: string;
  birthDate?: string | null;
  parentName?: string | null;
  parentPhone?: string | null;
  note?: string | null;
  status: StudentStatus;
};
/** O'quvchi akkaunti. Parol xeshi tranzaksiyadan oldin tayyorlanadi; keyin `resyncStudentParents` chaqirilsin. */
export async function createStudent(tx: Prisma.TransactionClient, actorId: string, d: NewStudent, password: string, passwordHash: string) {
  const u = await tx.user.create({
    data: {
      role: 'STUDENT',
      phone: d.phone,
      firstName: d.firstName,
      lastName: d.lastName,
      passwordHash,
      studentProfile: {
        create: { birthDate: dateOrNull(d.birthDate), parentName: d.parentName, parentPhone: d.parentPhone, note: d.note, status: d.status },
      },
    },
    select: studentSelect,
  });
  await savePassword(tx, u.id, password);
  await audit(tx, actorId, 'student.create', 'User', u.id);
  return u;
}
