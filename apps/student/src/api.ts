import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { ApiError, createApiClient, uz, type AuthResponse } from '@edex/shared';

/** Simulyatorda localhost ishlaydi; telefonda EXPO_PUBLIC_API_URL=http://<kompyuter IP>:4000 */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';
const KEY = 'edex_rt';

// Telefonda — Keychain/Keystore. Web (faqat dev tekshiruvi) — localStorage.
const store =
  Platform.OS === 'web'
    ? {
        get: async (k: string) => globalThis.localStorage?.getItem(k) ?? null,
        set: async (k: string, v: string) => globalThis.localStorage?.setItem(k, v),
        del: async (k: string) => globalThis.localStorage?.removeItem(k),
      }
    : { get: SecureStore.getItemAsync, set: SecureStore.setItemAsync, del: SecureStore.deleteItemAsync };

let accessToken: string | null = null;
let refreshing: Promise<AuthResponse | null> | null = null;
let onLogout: () => void = () => undefined;

export const getAccessToken = () => accessToken;

export const setOnLogout = (fn: () => void) => {
  onLogout = fn;
};

export async function saveSession(data: AuthResponse) {
  accessToken = data.accessToken;
  await store.set(KEY, data.refreshToken);
}

export async function clearSession() {
  accessToken = null;
  await store.del(KEY);
}

/** Chiqish: sessiya serverda ham yopiladi (ilova cookie'ga tayanmaydi). */
export async function endSession() {
  const refreshToken = await store.get(KEY).catch(() => null);
  if (refreshToken) await api.post('/auth/logout', { refreshToken }).catch(() => undefined);
  await clearSession();
}

/**
 * Refresh token rotatsiyasi: bir vaqtda bitta so'rov, yangi token darhol saqlanadi.
 * null — sessiya yo'q yoki tugagan. Aloqa bo'lmasa yoki server xato bersa — xato (sessiya saqlanib qoladi).
 */
export function refreshSession(): Promise<AuthResponse | null> {
  refreshing ??= (async () => {
    const refreshToken = await store.get(KEY).catch(() => null);
    if (!refreshToken) return null;
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    }).catch(() => {
      throw new ApiError(0, uz.errors.network);
    });
    if (!res.ok) {
      if (res.status !== 401) throw new ApiError(res.status, uz.errors.network);
      await clearSession();
      return null;
    }
    const data = (await res.json()) as AuthResponse;
    await saveSession(data);
    return data;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export const api = createApiClient({
  baseUrl: API_URL,
  getAccessToken: () => accessToken,
  refresh: async () => (await refreshSession())?.accessToken ?? null,
  onUnauthorized: () => onLogout(),
});

export const mediaUrl = (path: string | null | undefined) => (path ? `${API_URL}${path}` : null);

/** Rasm yuklash (expo-image-picker uri). */
export const uploadImage = <T,>(path: string, uri: string, mime = 'image/jpeg') =>
  uploadFile<T>(path, uri, mime === 'image/png' ? 'photo.png' : 'photo.jpg', mime);

/** Fayl yuklash (rasm yoki zip). Web'da uri → Blob, telefonda RN FormData {uri,name,type}. */
export async function uploadFile<T>(path: string, uri: string, name: string, mime: string): Promise<T> {
  const form = new FormData();
  if (Platform.OS === 'web') form.append('file', await (await fetch(uri)).blob(), name);
  else form.append('file', { uri, name, type: mime } as unknown as Blob);
  const send = () =>
    fetch(`${API_URL}${path}`, { method: 'POST', headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, body: form }).catch(() => {
      throw new ApiError(0, uz.errors.network);
    });
  let res = await send();
  if (res.status === 401 && (await refreshSession())) res = await send();
  const data = await res.json().catch(() => undefined);
  if (!res.ok) throw new Error(data?.error ?? 'Xatolik');
  return data as T;
}

/** Matnli dars/vazifa ko'rildi — ustoz "kim ko'rmadi"ni biladi. Xato bo'lsa jim (asosiy ishni to'xtatmaydi). */
export function reportViews(groupId: string, kind: 'LESSON' | 'ASSIGNMENT', itemIds: string[]) {
  if (itemIds.length) void api.post(`/groups/${groupId}/views`, { kind, itemIds: itemIds.slice(0, 200) }).catch(() => undefined);
}
