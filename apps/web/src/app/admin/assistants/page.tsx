'use client';

import { HandHelping } from 'lucide-react';
import { ASSISTANT_PERMISSIONS, teacherCreateSchema, teacherUpdateSchema, uz, type TeacherRow } from '@edex/shared';
import { CrudPage } from '@/components/crud-page';
import { activeTeachers, LoginSheetButton } from '@/components/login-sheet';
import type { FieldDef } from '@/components/entity-form';
import { Badge, PersonAvatar } from '@/components/ui';

const f = uz.fields;
const t = uz.assistant;

const fields: FieldDef[] = [
  { name: 'firstName', label: f.firstName },
  { name: 'lastName', label: f.lastName },
  { name: 'username', label: f.username, placeholder: 'yordamchi.ali' },
  { name: 'password', label: f.password, type: 'password', hint: f.passwordHint, createOnly: true },
  { name: 'salaryPercent', label: f.salaryPercent, type: 'number', hint: f.salaryPercentHint },
  { name: 'isAssistant', label: t.one, type: 'hidden' },
  { name: 'permissions', label: t.permissions, type: 'checklist', hint: t.permissionsHint, options: ASSISTANT_PERMISSIONS.map((p) => ({ value: p, label: t.perm[p] })) },
  { name: 'note', label: f.note, type: 'textarea' },
  { name: 'isActive', label: f.isActive, type: 'checkbox', editOnly: true },
];

/** Yordamchi ustozlar: Mentor va ustoz kabinetidan foydalanadi, faqat belgilangan bo'limlar ochiq. */
export default function AssistantsPage() {
  return (
    <CrudPage<TeacherRow>
      title={t.title}
      createLabel={t.newAssistant}
      endpoint="/admin/teachers"
      initialFilters={{ assistant: '1' }}
      emptyIcon={HandHelping}
      canResetPassword
      headerActions={<LoginSheetButton title={t.title} people={() => activeTeachers('1')} />}
      fields={fields}
      createSchema={teacherCreateSchema}
      updateSchema={teacherUpdateSchema}
      defaults={{ salaryPercent: '0', isAssistant: true, permissions: ['ATTENDANCE', 'GRADES', 'HOMEWORK', 'COINS'] }}
      toForm={(x) => ({
        firstName: x.firstName,
        lastName: x.lastName,
        username: x.username,
        salaryPercent: String(x.teacherProfile?.salaryPercent ?? 0),
        isAssistant: true,
        permissions: x.teacherProfile?.permissions ?? [],
        note: x.teacherProfile?.note ?? '',
        isActive: x.isActive,
      })}
      columns={[
        {
          label: f.fullName,
          render: (x) => (
            <span className="flex items-center gap-3">
              <PersonAvatar name={`${x.firstName} ${x.lastName}`} src={x.photoPath} />
              <span className="font-medium">
                {x.firstName} {x.lastName}
              </span>
            </span>
          ),
        },
        { label: f.username, render: (x) => <span className="font-mono">{x.username}</span> },
        {
          label: t.permissions,
          render: (x) => (
            <span className="flex max-w-md flex-wrap gap-1">
              {(x.teacherProfile?.permissions ?? []).map((p) => (
                <Badge key={p} tone="brand">
                  {t.perm[p].split(' (')[0]}
                </Badge>
              ))}
              {!x.teacherProfile?.permissions.length && <Badge tone="red">{t.count(0)}</Badge>}
            </span>
          ),
        },
        { label: t.groups, render: (x) => x._count.assistingGroups ?? 0 },
        {
          label: f.status,
          render: (x) => <Badge tone={x.isActive ? 'green' : 'red'}>{x.isActive ? uz.common.active : uz.common.inactive}</Badge>,
        },
      ]}
    />
  );
}
