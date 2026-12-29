'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { isDirector, supportSchema, uz, type HayitDates, type SupportInfo } from '@edex/shared';
import { toast } from '@/components/feedback';
import { InstallCard } from '@/components/install-card';
import { PasswordCard } from '@/components/password-card';
import { TourCard } from '@/components/tour';
import { Button, Card, ErrorText, Field, Input, PageHeader, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const t = uz.settings;
const KEY = ['/auth/support'];

function SupportForm({ initial }: { initial: SupportInfo }) {
  const qc = useQueryClient();
  const [telegram, setTelegram] = useState(initial.telegram ? `@${initial.telegram}` : '');
  const [error, setError] = useState<string>();
  const save = useMutation({
    mutationFn: () => api.put<SupportInfo>('/admin/support', { telegram }),
    onSuccess: (s) => {
      qc.setQueryData(KEY, s);
      setTelegram(s.telegram ? `@${s.telegram}` : '');
      toast.success(uz.common.saved);
    },
    onError: toast.error,
  });
  return (
    <Card className="md:col-span-2">
      <h2 className="font-semibold">{t.support}</h2>
      <p className="mb-3 text-sm text-ink-muted">{t.supportHint}</p>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const p = supportSchema.safeParse({ telegram });
          setError(p.error?.issues[0].message);
          if (p.success) save.mutate();
        }}
      >
        <div className="min-w-0 flex-1">
          <Field label={t.supportLabel} error={error}>
            <Input value={telegram} onChange={(e) => setTelegram(e.target.value)} placeholder="@username" autoCapitalize="none" spellCheck={false} />
          </Field>
        </div>
        <Button type="submit" disabled={save.isPending}>
          {uz.common.save}
        </Button>
      </form>
    </Card>
  );
}

const HAYIT_KEY = ['/admin/hayit'];

function HayitForm({ initial }: { initial: HayitDates }) {
  const qc = useQueryClient();
  const [dates, setDates] = useState(initial);
  const save = useMutation({
    mutationFn: () => api.put<HayitDates>('/admin/hayit', dates),
    onSuccess: (d) => {
      qc.setQueryData(HAYIT_KEY, d);
      void qc.invalidateQueries({ queryKey: ['/me/festival'] });
      toast.success(uz.common.saved);
    },
    onError: toast.error,
  });
  return (
    <Card className="md:col-span-2">
      <h2 className="font-semibold">{t.hayit}</h2>
      <p className="mb-3 text-sm text-ink-muted">{t.hayitHint}</p>
      <form
        className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        {(['ramazon', 'qurbon'] as const).map((k) => (
          <Field key={k} label={t[k]}>
            <Input type="date" value={dates[k] ?? ''} onChange={(e) => setDates((d) => ({ ...d, [k]: e.target.value || null }))} />
          </Field>
        ))}
        <Button type="submit" disabled={save.isPending}>
          {uz.common.save}
        </Button>
      </form>
    </Card>
  );
}

export default function SettingsPage() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: KEY, queryFn: () => api.get<SupportInfo>('/auth/support') });
  const hayit = useQuery({ queryKey: HAYIT_KEY, queryFn: () => api.get<HayitDates>('/admin/hayit'), enabled: isDirector(user) });
  return (
    <>
      <PageHeader title={t.title} />
      <ErrorText>{(q.error ?? hayit.error)?.message}</ErrorText>
      {q.isLoading && <Skeleton kind="form" />}
      <div className="grid max-w-3xl gap-4 md:grid-cols-2">
        {q.data && isDirector(user) && <SupportForm initial={q.data} />}
        {hayit.data && <HayitForm initial={hayit.data} />}
        <PasswordCard />
        <InstallCard />
        <TourCard id="ADMIN" />
      </div>
    </>
  );
}
