'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ApiError, loginSchema, uz } from '@edex/shared';
import { homeFor, useAuth } from '@/lib/auth';
import { BrandBackdrop } from '@/components/brand/BrandBackdrop';
import { Button, ErrorText, Field, Input, Logo } from '@/components/ui';

export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({ login: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace(homeFor(user.role));
  }, [user, loading, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = loginSchema.safeParse(form);
    if (!parsed.success) return setError(uz.errors.required);
    setBusy(true);
    setError(null);
    try {
      const u = await login(parsed.data);
      router.replace(homeFor(u.role));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : uz.errors.unknown);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative flex min-h-dvh items-center justify-center p-4">
      <BrandBackdrop />
      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4 rounded-[2rem] bg-white p-8 shadow-[0_24px_60px_-32px_rgba(51,117,0,0.35)] ring-1 ring-sand-200">
        <div className="flex flex-col items-center gap-3 pb-2 text-center">
          <Logo className="size-16 shadow-[0_24px_60px_-24px_rgba(51,117,0,0.55)]" />
          <div>
            <h1 className="text-3xl tracking-tight">{uz.appName}</h1>
            <p className="text-sm text-ink-muted">{uz.auth.title}</p>
          </div>
        </div>
        <Field label={uz.auth.login} invalid={!!error}>
          <Input
            autoFocus
            autoComplete="username"
            placeholder={uz.auth.loginPlaceholder}
            value={form.login}
            onChange={(e) => setForm({ ...form, login: e.target.value })}
          />
        </Field>
        <Field label={uz.auth.password} invalid={!!error}>
          <Input
            type="password"
            autoComplete="current-password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? uz.common.loading : uz.auth.submit}
        </Button>
      </form>
    </main>
  );
}
