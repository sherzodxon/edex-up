'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { festivalMessageSchema, FESTIVALS, isDirector, supportSchema, uz, type FestivalId, type FestivalMessages, type FestivalToday, type HayitDates, type SupportInfo } from '@edex/shared';
import { toast } from '@/components/feedback';
import { FestiveBanner } from '@/components/festival';
import { InstallCard } from '@/components/install-card';
import { PasswordCard } from '@/components/password-card';
import { TourCard } from '@/components/tour';
import { Button, Card, ErrorText, Field, Input, PageHeader, Select, Skeleton, Textarea } from '@/components/ui';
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

const FESTIVALS_KEY = ['/admin/festivals'];

function FestivalForm({ saved, today }: { saved: FestivalMessages; today: FestivalId | null }) {
  const qc = useQueryClient();
  const [id, setId] = useState<FestivalId>(today ?? 'NEW_YEAR');
  // saqlanmagan matn boshqa bayramga o'tib qaytganda yo'qolmaydi
  const [drafts, setDrafts] = useState<FestivalMessages>({});
  const standard = { title: uz.festival[id].title, text: uz.festival[id].text };
  const current = saved[id] ?? standard;
  const value = drafts[id] ?? current;
  const set = (d: Partial<typeof value>) => setDrafts((all) => ({ ...all, [id]: { ...value, ...d } }));
  const same = (a: typeof value, b: typeof value) => a.title === b.title && a.text === b.text;
  const save = useMutation({
    mutationFn: () => api.put<FestivalMessages>(`/admin/festivals/${id}`, value),
    onSuccess: (d) => {
      qc.setQueryData(FESTIVALS_KEY, d);
      setDrafts((all) => ({ ...all, [id]: undefined }));
      void qc.invalidateQueries({ queryKey: ['/me/festival'] });
      toast.success(uz.common.saved);
    },
    onError: toast.error,
  });
  return (
    <Card className="md:col-span-2">
      <h2 className="font-semibold">{t.festival}</h2>
      <p className="mb-3 text-sm text-ink-muted">{t.festivalHint}</p>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <Field label={t.festivalPick}>
          <Select value={id} disabled={save.isPending} onChange={(e) => setId(e.target.value as FestivalId)}>
            {(Object.keys(FESTIVALS) as FestivalId[]).map((k) => (
              <option key={k} value={k}>
                {uz.festival[k].name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t.festivalTitle}>
          <Input value={value.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <Field label={t.festivalText}>
          <Textarea value={value.text} maxLength={300} onChange={(e) => set({ text: e.target.value })} />
        </Field>
        <div>
          <p className="mb-1.5 text-sm text-ink-muted">{t.festivalPreview}</p>
          <FestiveBanner id={id} message={value} />
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" disabled={save.isPending || same(value, standard)} onClick={() => set(standard)}>
            {t.festivalReset}
          </Button>
          <Button type="submit" disabled={save.isPending || same(value, current) || !festivalMessageSchema.safeParse(value).success}>
            {uz.common.save}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export default function SettingsPage() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: KEY, queryFn: () => api.get<SupportInfo>('/auth/support') });
  const hayit = useQuery({ queryKey: HAYIT_KEY, queryFn: () => api.get<HayitDates>('/admin/hayit'), enabled: isDirector(user) });
  const festivals = useQuery({ queryKey: FESTIVALS_KEY, queryFn: () => api.get<FestivalMessages>('/admin/festivals'), enabled: isDirector(user) });
  const today = useQuery({ queryKey: ['/me/festival'], queryFn: () => api.get<FestivalToday>('/me/festival'), staleTime: 60 * 60_000 });
  return (
    <>
      <PageHeader title={t.title} />
      <ErrorText>{(q.error ?? hayit.error ?? festivals.error)?.message}</ErrorText>
      {q.isLoading && <Skeleton kind="form" />}
      <div className="grid max-w-3xl gap-4 md:grid-cols-2">
        {q.data && isDirector(user) && <SupportForm initial={q.data} />}
        {hayit.data && <HayitForm initial={hayit.data} />}
        {festivals.data && !today.isLoading && <FestivalForm saved={festivals.data} today={today.data?.id ?? null} />}
        <PasswordCard />
        <InstallCard />
        <TourCard id="ADMIN" />
      </div>
    </>
  );
}
