'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AuthResponse, AuthUser, LoginInput, Role } from '@edex/shared';
import { api, refreshSession, setAccessToken } from './api';

type AuthState = {
  user: AuthUser | null;
  loading: boolean;
  login: (input: LoginInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export const homeFor = (role: Role) => ({ ADMIN: '/admin', TEACHER: '/teacher', STUDENT: '/student' })[role];

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    refreshSession().then((data) => {
      setUser(data?.user ?? null);
      setLoading(false);
    });
  }, []);

  const login = useCallback(async (input: LoginInput) => {
    const data = await api.post<AuthResponse>('/auth/login', input);
    setAccessToken(data.accessToken);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    await api.post('/auth/logout', { role: user?.role }).catch(() => undefined);
    setAccessToken(null);
    setUser(null);
    window.location.href = '/login';
  }, [user?.role]);

  return <AuthContext.Provider value={{ user, loading, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth AuthProvider ichida ishlatilishi kerak');
  return ctx;
}
