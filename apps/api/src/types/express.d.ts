import type { Role } from '@edex/db';

declare global {
  namespace Express {
    interface Request {
      auth?: { userId: string; role: Role; sessionId: string };
      /** /groups/:gid/* ichida: staff = admin yoki guruh ustozi, member = guruhdagi o'quvchi */
      groupAccess?: 'staff' | 'member';
    }
  }
}

export {};
