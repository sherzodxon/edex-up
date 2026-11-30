import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AuthResponse, AuthUser } from '@edex/shared';
import { uz } from '@edex/shared';
import { api, clearSession, refreshSession, saveSession, setOnLogout } from './api';
import { listenTaps, registerPush, unregisterPush } from './push';

type Auth = {
  user: AuthUser | null;
  booting: boolean;
  login: (login: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};
const Ctx = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    setOnLogout(() => {
      clearSession();
      setUser(null);
    });
    refreshSession().then((d) => {
      setUser(d?.user.role === 'TEACHER' ? d.user : null);
      setBooting(false);
    });
    return listenTaps();
  }, []);

  // Kirgandan keyin push tokenini ro'yxatdan o'tkazish
  useEffect(() => {
    if (user) registerPush();
  }, [user]);

  const login = useCallback(async (login: string, password: string) => {
    const data = await api.post<AuthResponse>('/auth/login', { login, password, deviceName: uz.mentor.appName });
    if (data.user.role !== 'TEACHER') throw new Error(uz.mentor.onlyTeachers);
    await saveSession(data);
    setUser(data.user);
  }, []);

  const logout = useCallback(async () => {
    await unregisterPush();
    await api.post('/auth/logout').catch(() => undefined);
    await clearSession();
    setUser(null);
  }, []);

  return <Ctx.Provider value={{ user, booting, login, logout }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('AuthProvider kerak');
  return c;
}
