import type { Role } from '@edex/db';

declare global {
  namespace Express {
    interface Request {
      auth?: { userId: string; role: Role; sessionId: string; adminProfile: { position: string; permissions: string[] } | null };
      /** /groups/:gid/* ichida: staff = admin yoki guruh ustozi, member = guruhdagi o'quvchi */
      groupAccess?: 'staff' | 'member';
      /** yordamchi ustoz ruxsatlari (staff bo'lsa); null/undefined — cheklovsiz */
      perms?: import('@edex/shared').AssistantPermission[] | null;
    }
  }
}

export {};
