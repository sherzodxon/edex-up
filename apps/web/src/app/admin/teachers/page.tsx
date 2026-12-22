'use client';

import { teacherCreateSchema, teacherUpdateSchema, uz, type TeacherRow } from '@edex/shared';
import { CrudPage } from '@/components/crud-page';
import { activeTeachers, LoginSheetButton } from '@/components/login-sheet';
import type { FieldDef } from '@/components/entity-form';
import { Badge, PersonAvatar } from '@/components/ui';

const f = uz.fields;

const fields: FieldDef[] = [
  { name: 'firstName', label: f.firstName },
  { name: 'lastName', label: f.lastName },
  { name: 'username', label: f.username, placeholder: 'aziz.k' },
  { name: 'password', label: f.password, type: 'password', hint: f.passwordHint, createOnly: true },
  { name: 'salaryPercent', label: f.salaryPercent, type: 'number', hint: f.salaryPercentHint },
  { name: 'note', label: f.note, type: 'textarea' },
  { name: 'isActive', label: f.isActive, type: 'checkbox', editOnly: true },
];

export default function TeachersPage() {
  return (
    <CrudPage<TeacherRow>
      title={uz.nav.teachers}
      createLabel={uz.admin.newTeacher}
      endpoint="/admin/teachers"
      initialFilters={{ assistant: '0' }}
      canResetPassword
      headerActions={<LoginSheetButton title={uz.nav.teachers} people={() => activeTeachers('0')} />}
      fields={fields}
      createSchema={teacherCreateSchema}
      updateSchema={teacherUpdateSchema}
      defaults={{ salaryPercent: '0' }}
      toForm={(t) => ({
        firstName: t.firstName,
        lastName: t.lastName,
        username: t.username,
        salaryPercent: String(t.teacherProfile?.salaryPercent ?? 0),
        note: t.teacherProfile?.note ?? '',
        isActive: t.isActive,
      })}
      columns={[
        {
          label: f.fullName,
          render: (t) => (
            <span className="flex items-center gap-3">
              <PersonAvatar name={`${t.firstName} ${t.lastName}`} src={t.photoPath} />
              <span className="font-medium">
                {t.firstName} {t.lastName}
              </span>
            </span>
          ),
        },
        { label: f.username, render: (t) => <span className="font-mono">{t.username}</span> },
        { label: f.salaryPercent, render: (t) => `${t.teacherProfile?.salaryPercent ?? 0}%` },
        { label: uz.nav.groups, render: (t) => t._count.teachingGroups },
        {
          label: f.status,
          render: (t) => <Badge tone={t.isActive ? 'green' : 'red'}>{t.isActive ? uz.common.active : uz.common.inactive}</Badge>,
        },
      ]}
    />
  );
}
