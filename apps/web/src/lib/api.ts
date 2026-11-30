'use client';

import { ApiError, createApiClient, uz, type AuthResponse } from '@edex/shared';

// Access token faqat xotirada; refresh token httpOnly cookie'da.
let accessToken: string | null = null;
let refreshing: Promise<AuthResponse | null> | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

/** Bir vaqtda bitta refresh: rotatsiyada eski token qayta ishlatilmasin. */
export function refreshSession(): Promise<AuthResponse | null> {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
    .then((r) => (r.ok ? (r.json() as Promise<AuthResponse>) : null))
    .catch(() => null)
    .then((data) => {
      accessToken = data?.accessToken ?? null;
      return data;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export const api = createApiClient({
  baseUrl: '/api',
  getAccessToken: () => accessToken,
  refresh: async () => (await refreshSession())?.accessToken ?? null,
  onUnauthorized: () => {
    if (typeof window !== 'undefined' && window.location.pathname !== '/login') window.location.href = '/login';
  },
});

/** Fayl yuklash (XHR — yuklanish foizi uchun). 401 bo'lsa bir marta refresh qilib qayta urinadi. */
export async function uploadFile<T>(path: string, file: File, onProgress?: (pct: number) => void): Promise<T> {
  const send = (token: string | null) =>
    new Promise<{ status: number; body: { error?: string } | undefined }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${process.env.NEXT_PUBLIC_API_URL}${path}`);
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
      xhr.onload = () => {
        let body;
        try {
          body = JSON.parse(xhr.responseText);
        } catch {
          body = undefined;
        }
        resolve({ status: xhr.status, body });
      };
      xhr.onerror = () => reject(new ApiError(0, uz.errors.network));
      const form = new FormData();
      form.append('file', file);
      xhr.send(form);
    });

  let r = await send(accessToken);
  if (r.status === 401) {
    const fresh = await refreshSession();
    if (fresh) r = await send(fresh.accessToken);
  }
  if (r.status >= 400) throw new ApiError(r.status, r.body?.error ?? uz.errors.unknown);
  return r.body as T;
}

/** Yuklab olish havolasini olib, brauzerda ochadi. */
export async function openDownload(urlEndpoint: string) {
  const { path } = await api.get<{ path: string }>(urlEndpoint);
  window.location.href = `/api${path}`;
}

/** Avtorizatsiyali fayl (Excel) yuklab olish: token sarlavhada, shuning uchun oddiy havola emas. */
export async function downloadFile(path: string, filename: string) {
  const get = (token: string | null) => fetch(`/api${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: 'include' });
  let r = await get(accessToken);
  if (r.status === 401) {
    const fresh = await refreshSession();
    if (fresh) r = await get(fresh.accessToken);
  }
  if (!r.ok) {
    const body = (await r.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(r.status, body?.error ?? uz.errors.unknown);
  }
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
