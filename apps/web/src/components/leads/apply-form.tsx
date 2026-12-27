'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { CircleCheck, DoorClosed } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ApiError, createApiClient, leadApplySchema, uz, type LeadFormInfo } from '@edex/shared';
import { Button, EmptyState, ErrorText, Field, Input, Logo, Select, Skeleton, Textarea } from '../ui';

const t = uz.apply;
// proxy'siz to'g'ridan-to'g'ri: IP bo'yicha cheklov haqiqiy manzilni ko'rsin
const api = createApiClient({ baseUrl: process.env.NEXT_PUBLIC_API_URL!, getAccessToken: () => null });
const EMPTY = { firstName: '', lastName: '', phone: '', courseId: '', availability: '', comment: '', website: '' };

export function ApplyForm() {
  const source = useSearchParams().get('manba')?.toUpperCase();
  const info = useQuery({ queryKey: ['/apply'], queryFn: () => api.get<LeadFormInfo>('/apply') });
  const [v, setV] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const send = useMutation({
    mutationFn: (d: unknown) => api.post('/apply', d),
    onError: (e) => e instanceof ApiError && e.details && setErrors(e.details),
  });
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = leadApplySchema.safeParse({ ...v, courseId: v.courseId || null, source });
    setErrors(parsed.success ? {} : parsed.error.flatten().fieldErrors);
    if (parsed.success) send.mutate(parsed.data);
  }

  return (
    <div className="w-full max-w-md rounded-[2rem] bg-white p-6 shadow-[0_24px_60px_-32px_rgba(51,117,0,0.35)] ring-1 ring-sand-200 sm:p-8">
      <div className="mb-6 flex flex-col items-center gap-3 text-center">
        <Logo className="size-14 shadow-[0_24px_60px_-24px_rgba(51,117,0,0.55)]" />
        <div>
          <h1 className="text-3xl tracking-tight">{t.title}</h1>
          <p className="mt-1 text-sm text-ink-muted">EdEx Academy. {t.subtitle}</p>
        </div>
      </div>

      {info.isLoading ? (
        <Skeleton kind="form" />
      ) : info.error ? (
        <ErrorText>{info.error.message}</ErrorText>
      ) : !info.data?.enabled ? (
        <EmptyState bare small icon={DoorClosed} text={t.closed} />
      ) : send.isSuccess ? (
        <div role="status" className="flex flex-col items-center gap-3 py-6 text-center">
          <CircleCheck className="size-14 text-brand-600" strokeWidth={1.5} aria-hidden />
          <h2 className="text-2xl">{t.doneTitle}</h2>
          <p className="text-ink-muted">{t.doneText}</p>
          <Button
            variant="ghost"
            onClick={() => {
              setV({ ...EMPTY, phone: v.phone });
              send.reset();
            }}
          >
            {t.again}
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={uz.fields.firstName} error={errors.firstName?.[0]}>
              <Input autoComplete="given-name" maxLength={60} value={v.firstName} onChange={set('firstName')} />
            </Field>
            <Field label={uz.fields.lastName} error={errors.lastName?.[0]}>
              <Input autoComplete="family-name" maxLength={60} value={v.lastName} onChange={set('lastName')} />
            </Field>
          </div>
          <Field label={uz.fields.phone} error={errors.phone?.[0]} hint={t.privacy}>
            <Input type="tel" inputMode="tel" autoComplete="tel" placeholder="+998 90 123 45 67" value={v.phone} onChange={set('phone')} />
          </Field>
          <Field label={t.course}>
            <Select value={v.courseId} onChange={set('courseId')}>
              <option value="">{t.courseAny}</option>
              {info.data.courses.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </Field>
          <Field label={t.availability}>
            <Input maxLength={200} placeholder={t.availabilityHint} value={v.availability} onChange={set('availability')} />
          </Field>
          <Field label={t.comment}>
            <Textarea maxLength={500} value={v.comment} onChange={set('comment')} />
          </Field>
          {/* bot tuzog'i: ekranda ham, ekran o'qigichda ham yo'q */}
          <div aria-hidden className="absolute -left-[9999px]">
            <input tabIndex={-1} autoComplete="off" name="website" value={v.website} onChange={set('website')} />
          </div>
          <ErrorText>{send.error?.message}</ErrorText>
          <Button type="submit" className="w-full" disabled={send.isPending}>
            {send.isPending ? uz.common.loading : t.submit}
          </Button>
        </form>
      )}
    </div>
  );
}
