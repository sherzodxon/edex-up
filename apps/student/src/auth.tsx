import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AuthResponse, AuthUser } from '@edex/shared';
import { uz } from '@edex/shared';
import { api, clearSession, endSession, refreshSession, saveSession, setOnLogout } from './api';
import { listenTaps, registerPush, unregisterPush } from './push';

type Auth = {
  user: AuthUser | null;
  booting: boolean;
  /** Ilova ochilganda server bilan aloqa bo'lmadi — kirish oynasi emas, qayta urinish ko'rsatiladi */
  offline: boolean;
  retry: () => void;
  login: (login: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};
const Ctx = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [booting, setBooting] = useState(true);
  const [offline, setOffline] = useState(false);
  const qc = useQueryClient();

  const boot = useCallback(() => {
    setBooting(true);
    setOffline(false);
    refreshSession()
      .then((d) => setUser(d?.user.role === 'STUDENT' ? d.user : null))
      .catch(() => setOffline(true))
      .finally(() => setBooting(false));
  }, []);

  // keyingi foydalanuvchi oldingisining ma'lumotini ko'rmasin
  const reset = useCallback(() => {
    setUser(null);
    qc.clear();
  }, [qc]);

  useEffect(() => {
    setOnLogout(() => {
      void clearSession();
      reset();
    });
    boot();
    return listenTaps();
  }, [boot, reset]);

  // Kirgandan keyin push tokenini ro'yxatdan o'tkazish
  useEffect(() => {
    if (user) registerPush();
  }, [user]);

  const login = useCallback(async (login: string, password: string) => {
    const data = await api.post<AuthResponse>('/auth/login', { login, password, deviceName: uz.studentApp.appName });
    if (data.user.role !== 'STUDENT') {
      await api.post('/auth/logout', { refreshToken: data.refreshToken }).catch(() => undefined);
      throw new Error(uz.studentApp.onlyStudents);
    }
    await saveSession(data);
    setUser(data.user);
  }, []);

  const logout = useCallback(async () => {
    await unregisterPush();
    await endSession();
    reset();
  }, [reset]);

  return <Ctx.Provider value={{ user, booting, offline, retry: boot, login, logout }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('AuthProvider kerak');
  return c;
}
