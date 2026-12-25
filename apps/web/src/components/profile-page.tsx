'use client';

import { Pencil } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { formatDateOnly, formatPhone, passwordChangeSchema, profileUpdateSchema, uz, type MyProfile } from '@edex/shared';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { EntityForm } from './entity-form';
import { InstallCard } from './install-card';
import { FileButton } from './lms/file-button';
import { TourCard } from './tour';
import { Button, Card, ErrorText, InfoRow, PageHeader, Spinner } from './ui';
import { toast } from '@/components/feedback';

const t = uz.profile;

/** Ustoz va o'quvchi profili: rasm, shaxsiy ma'lumot (faqat o'qish), ijtimoiy sahifalar (ustoz), parol. */
export function ProfilePage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['/me'], queryFn: () => api.get<MyProfile>('/me') });
  const [form, setForm] = useState<'password' | 'social' | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['/me'] });

  if (q.isLoading) return <Spinner />;
  if (!q.data) return <ErrorText>{q.error?.message}</ErrorText>;
  const { user, avatarPath, birthDate, telegram, instagram } = q.data;
  const teacher = user.role === 'TEACHER';

  return (
    <>
      <PageHeader title={t.title} />
      <div className="grid max-w-3xl gap-4 md:grid-cols-2">
        <Card className="flex flex-col items-center gap-3 text-center">
          <div className="grid size-28 place-items-center overflow-hidden rounded-full bg-brand-50 text-3xl font-semibold text-brand-700">
            {avatarPath ? <img src={`/api${avatarPath}`} alt={fullName(user)} className="size-full object-cover" /> : user.firstName[0]}
          </div>
          <FileButton label={t.changeAvatar} accept="image/jpeg,image/png" endpoint="/me/avatar" maxBytes={5 * 1024 * 1024} onDone={refresh} />
          <div className="font-semibold">{fullName(user)}</div>
        </Card>
        <Card>
          <h2 className="mb-1 text-xs font-semibold text-ink-muted uppercase">{t.personal}</h2>
          <InfoRow label={uz.fields.firstName} value={user.firstName} />
          <InfoRow label={uz.fields.lastName} value={user.lastName} />
          {user.phone && <InfoRow label={uz.fields.phone} value={formatPhone(user.phone)} />}
          {user.username && <InfoRow label={uz.fields.username} value={user.username} />}
          {birthDate && <InfoRow label={uz.fields.birthDate} value={formatDateOnly(birthDate)} />}
          <InfoRow label={t.branch} value={t.branchName} />
          <p className="mt-2 text-xs text-ink-muted">{t.lockedHint}</p>
        </Card>
        {teacher && (
          <Card>
            <h2 className="mb-1 text-xs font-semibold text-ink-muted uppercase">{t.social}</h2>
            <InfoRow label={t.telegram} value={telegram ? `@${telegram}` : ''} />
            <InfoRow label={t.instagram} value={instagram ? `@${instagram}` : ''} />
            <p className="my-2 text-xs text-ink-muted">{t.socialHint}</p>
            <Button size="sm" variant="secondary" onClick={() => setForm('social')}>
              <Pencil className="size-3.5" aria-hidden />
              {uz.common.edit}
            </Button>
          </Card>
        )}
        <Card>
          <h2 className="mb-2 text-xs font-semibold text-ink-muted uppercase">{t.settings}</h2>
          <Button variant="secondary" onClick={() => setForm('password')}>
            {t.password}
          </Button>
        </Card>
        <InstallCard />
        <TourCard id={user.role} />
      </div>

      {form === 'social' && (
        <EntityForm
          title={t.social}
          isEdit
          fields={[
            { name: 'telegram', label: t.telegram, placeholder: '@username' },
            { name: 'instagram', label: t.instagram, placeholder: '@username' },
          ]}
          initial={{ telegram: telegram ?? '', instagram: instagram ?? '' }}
          schema={profileUpdateSchema}
          onSubmit={async (data) => {
            await api.patch('/me', data);
            setForm(null);
            refresh();
          }}
          onClose={() => setForm(null)}
        />
      )}
      {form === 'password' && (
        <EntityForm
          title={t.password}
          fields={[
            { name: 'currentPassword', label: t.currentPassword, type: 'password' },
            { name: 'newPassword', label: t.newPassword, type: 'password', hint: user?.role === 'ADMIN' ? undefined : t.passwordSeen },
          ]}
          initial={{}}
          schema={passwordChangeSchema}
          onSubmit={async (data) => {
            await api.post('/me/password', data);
            setForm(null);
            toast.success(t.passwordChanged);
          }}
          onClose={() => setForm(null)}
        />
      )}
    </>
  );
}
