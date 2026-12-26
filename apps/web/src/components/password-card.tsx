'use client';

import { useState } from 'react';
import { passwordChangeSchema, uz } from '@edex/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { EntityForm } from './entity-form';
import { toast } from './feedback';
import { Button, Card } from './ui';

const t = uz.profile;

/** O'z parolini almashtirish: profil sahifasi va admin sozlamalarida. */
export function PasswordCard() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Card>
        <h2 className="mb-2 text-xs font-semibold text-ink-muted uppercase">{t.settings}</h2>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          {t.password}
        </Button>
      </Card>
      {open && (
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
            setOpen(false);
            toast.success(t.passwordChanged);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
