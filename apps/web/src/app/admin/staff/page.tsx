'use client';

import { UserCog } from 'lucide-react';
import { ADMIN_PERMISSIONS, ADMIN_POSITIONS, POSITION_PRESETS, staffCreateSchema, staffUpdateSchema, uz, type AdminPosition, type StaffRow } from '@edex/shared';
import { CrudPage } from '@/components/crud-page';
import type { FieldDef } from '@/components/entity-form';
import { Badge } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { enumOptions, fullName } from '@/lib/options';

const f = uz.fields;
const t = uz.staff;

const fields: FieldDef[] = [
  { name: 'firstName', label: f.firstName },
  { name: 'lastName', label: f.lastName },
  { name: 'username', label: f.username, placeholder: 'buxgalter.ali' },
  { name: 'password', label: f.password, type: 'password', hint: f.passwordHint, createOnly: true },
  {
    name: 'position',
    label: t.position,
    type: 'select',
    hint: t.positionHint,
    options: enumOptions(ADMIN_POSITIONS, t.positions),
    fills: (v) => ({ permissions: [...(POSITION_PRESETS[v as AdminPosition] ?? [])] }),
  },
  {
    name: 'permissions',
    label: t.permissions,
    type: 'checklist',
    hint: t.permissionsHint,
    options: ADMIN_PERMISSIONS.map((p) => ({ value: p, label: t.perm[p] })),
    when: (v) => !!v.position && v.position !== 'DIRECTOR',
  },
  { name: 'isActive', label: f.isActive, type: 'checkbox', editOnly: true },
];

/** Admin panel xodimlari: lavozim va ruxsatlar (faqat direktor). */
export default function StaffPage() {
  const { user } = useAuth();
  return (
    <CrudPage<StaffRow>
      title={t.title}
      createLabel={t.add}
      endpoint="/admin/staff"
      emptyIcon={UserCog}
      canResetPassword
      fields={fields}
      createSchema={staffCreateSchema}
      updateSchema={staffUpdateSchema}
      defaults={{ position: 'ADMINISTRATOR', permissions: [...POSITION_PRESETS.ADMINISTRATOR] }}
      toForm={(x) => ({
        firstName: x.firstName,
        lastName: x.lastName,
        username: x.username,
        position: x.adminProfile?.position ?? '',
        permissions: x.adminProfile?.permissions ?? [],
        isActive: x.isActive,
      })}
      columns={[
        {
          label: f.fullName,
          render: (x) => (
            <span className="font-medium">
              {fullName(x)} {x.id === user?.id && <span className="font-normal text-ink-muted">({t.you})</span>}
            </span>
          ),
        },
        { label: t.position, render: (x) => (x.adminProfile ? t.positions[x.adminProfile.position] : uz.common.none) },
        { label: f.username, render: (x) => <span className="font-mono">{x.username}</span> },
        {
          label: t.permissions,
          render: (x) => (
            <span className="flex max-w-md flex-wrap gap-1">
              {x.adminProfile?.position === 'DIRECTOR' ? (
                <Badge tone="green">{t.all}</Badge>
              ) : x.adminProfile?.permissions.length ? (
                x.adminProfile.permissions.map((p) => (
                  <Badge key={p} tone="brand">
                    {t.perm[p].split(/ \(|: /)[0]}
                  </Badge>
                ))
              ) : (
                <Badge tone="red">{t.none}</Badge>
              )}
            </span>
          ),
        },
        { label: f.status, render: (x) => <Badge tone={x.isActive ? 'green' : 'red'}>{x.isActive ? uz.common.active : uz.common.inactive}</Badge> },
      ]}
    />
  );
}
