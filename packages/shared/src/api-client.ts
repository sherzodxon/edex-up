import { uz } from './messages/uz';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: Record<string, string[] | undefined>,
  ) {
    super(message);
  }
}

export type ApiClientOptions = {
  baseUrl: string;
  getAccessToken: () => string | null;
  /** Yangi access token qaytaradi yoki null (refresh muvaffaqiyatsiz). */
  refresh?: () => Promise<string | null>;
  /** Refresh ham o'tmasa chaqiriladi (masalan, /login'ga yo'naltirish). */
  onUnauthorized?: () => void;
};

/** Web va Expo ilovalari uchun umumiy fetch klient. */
export function createApiClient(opts: ApiClientOptions) {
  async function request<T>(method: string, path: string, body?: unknown, retry = true): Promise<T> {
    const token = opts.getAccessToken();
    let res: Response;
    try {
      res = await fetch(opts.baseUrl + path, {
        method,
        credentials: 'include',
        headers: {
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, uz.errors.network);
    }

    if (res.status === 401 && token) {
      if (retry && opts.refresh && (await opts.refresh())) return request<T>(method, path, body, false);
      opts.onUnauthorized?.();
    }

    const data: { error?: string; details?: ApiError['details'] } | undefined =
      res.status === 204 ? undefined : ((await res.json().catch(() => undefined)) as typeof data);
    if (!res.ok) throw new ApiError(res.status, data?.error ?? uz.errors.unknown, data?.details);
    return data as T;
  }

  return {
    get: <T>(path: string) => request<T>('GET', path),
    post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
    patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
    put: <T = void>(path: string, body: unknown) => request<T>('PUT', path, body),
    delete: <T = void>(path: string) => request<T>('DELETE', path),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

/** `{ a: 1, b: undefined }` → "?a=1" */
export function toQuery(params: Record<string, string | number | undefined | null>): string {
  const s = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '') as [string, string][],
  ).toString();
  return s ? `?${s}` : '';
}
