'use client';

import { useQueryClient } from '@tanstack/react-query';
import { LogOut, PhoneCall, ScanFace, Send } from 'lucide-react';
import {
  formatDateOnly,
  formatDateTashkent,
  formatPhone,
  STUDENT_STATUSES,
  studentCreateSchema,
  studentUpdateSchema,
  toDateInput,
  uz,
  type GroupRow,
  type StudentRow,
} from '@edex/shared';
import { useState } from 'react';
import { CrudPage } from '@/components/crud-page';
import { FacePhotoModal } from '@/components/face-photo-modal';
import { ParentTelegramModal } from '@/components/parent-telegram-modal';
import { ContactModal } from '@/components/retention/contact-modal';
import { LeaveModal } from '@/components/retention/leave-modal';
import type { FieldDef } from '@/components/entity-form';
import { Badge, Button, PersonAvatar } from '@/components/ui';
import { enumOptions, fullName, useAll } from '@/lib/options';

const f = uz.fields;
const statusOptions = enumOptions(STUDENT_STATUSES, uz.studentStatus);
/** «Ketgan»ga faqat «Ketdi» tugmasi bilan (sabab majburiy); ketgan o'quvchini shu yerdan qaytarish mumkin */
const stayOptions = statusOptions.filter((o) => o.value !== 'LEFT');
const statusTone = { ACTIVE: 'green', FROZEN: 'amber', LEFT: 'slate' } as const;

const fields: FieldDef[] = [
  { name: 'firstName', label: f.firstName },
  { name: 'lastName', label: f.lastName },
  { name: 'phone', label: f.phone, type: 'tel', placeholder: '+998 90 123 45 67' },
  { name: 'password', label: f.password, type: 'password', hint: f.passwordHint, createOnly: true },
  { name: 'birthDate', label: f.birthDate, type: 'date' },
  { name: 'parentName', label: f.parentName },
  { name: 'parentPhone', label: f.parentPhone, type: 'tel' },
  { name: 'status', label: f.status, type: 'select', options: stayOptions, when: (v) => !v.wasLeft },
  { name: 'status', label: f.status, type: 'select', options: statusOptions, when: (v) => !!v.wasLeft },
  { name: 'note', label: f.note, type: 'textarea' },
  { name: 'isActive', label: f.isActive, type: 'checkbox', editOnly: true },
];

export default function StudentsPage() {
  const groups = useAll<GroupRow>('/admin/groups');
  const [face, setFace] = useState<StudentRow | null>(null);
  const [contact, setContact] = useState<StudentRow | null>(null);
  const [leaving, setLeaving] = useState<StudentRow | null>(null);
  const [parents, setParents] = useState<StudentRow | null>(null);
  const qc = useQueryClient();

  return (
    <>
    <CrudPage<StudentRow>
      iconActions
      rowActions={(s) => (
        <>
          <Button size="sm" variant="ghost" onClick={() => setFace(s)}>
            <ScanFace className="size-4" aria-hidden />
            {uz.face.photo}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setParents(s)}>
            <Send className="size-4" aria-hidden />
            {uz.parents.button}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setContact(s)}>
            <PhoneCall className="size-4" aria-hidden />
            {uz.retention.contact}
          </Button>
          {s.studentProfile?.status !== 'LEFT' && (
            <Button size="sm" variant="ghost" onClick={() => setLeaving(s)}>
              <LogOut className="size-4" aria-hidden />
              {uz.retention.leave}
            </Button>
          )}
        </>
      )}
      title={uz.nav.students}
      createLabel={uz.admin.newStudent}
      endpoint="/admin/students"
      canResetPassword
      fields={fields}
      createSchema={studentCreateSchema}
      updateSchema={studentUpdateSchema}
      defaults={{ status: 'ACTIVE' }}
      filters={[
        { name: 'groupId', label: f.group, options: (groups.data ?? []).map((g) => ({ value: g.id, label: g.name })) },
        { name: 'status', label: f.status, options: statusOptions },
      ]}
      toForm={(s) => ({
        firstName: s.firstName,
        lastName: s.lastName,
        phone: s.phone,
        birthDate: toDateInput(s.studentProfile?.birthDate),
        parentName: s.studentProfile?.parentName ?? '',
        parentPhone: s.studentProfile?.parentPhone ?? '',
        status: s.studentProfile?.status ?? 'ACTIVE',
        wasLeft: s.studentProfile?.status === 'LEFT',
        note: s.studentProfile?.note ?? '',
        isActive: s.isActive,
      })}
      columns={[
        {
          label: f.fullName,
          render: (s) => (
            <div className="flex items-center gap-3">
              <PersonAvatar name={fullName(s)} src={s.photoPath} onClick={() => setFace(s)} label={uz.face.photo} />
              <div>
                <div className="font-medium">
                  {s.firstName} {s.lastName}
                </div>
                {s.studentProfile?.birthDate && (
                  <div className="text-xs text-sand-500">{formatDateOnly(s.studentProfile.birthDate)}</div>
                )}
              </div>
            </div>
          ),
        },
        { label: f.phone, render: (s) => formatPhone(s.phone), className: 'whitespace-nowrap' },
        { label: f.groups, render: (s) => s.studentGroups.map((g) => g.group.name).join(', ') || uz.common.none },
        {
          label: f.status,
          render: (s) => (
            <div className="flex flex-wrap gap-1">
              {s.studentProfile && (
                <Badge tone={statusTone[s.studentProfile.status]}>{uz.studentStatus[s.studentProfile.status]}</Badge>
              )}
              {!s.isActive && <Badge tone="red">{uz.common.inactive}</Badge>}
            </div>
          ),
        },
        { label: f.createdAt, render: (s) => formatDateTashkent(s.createdAt), className: 'whitespace-nowrap' },
      ]}
    />
    {face && (
      <FacePhotoModal
        studentId={face.id}
        name={fullName(face)}
        onClose={() => {
          setFace(null);
          // yangi rasm ro'yxatda ham ko'rinsin
          void qc.invalidateQueries({ queryKey: ['/admin/students'] });
        }}
      />
    )}
    {contact && <ContactModal studentId={contact.id} name={fullName(contact)} onClose={() => setContact(null)} />}
    {leaving && (
      <LeaveModal
        student={leaving}
        onClose={() => setLeaving(null)}
        onDone={() => {
          setLeaving(null);
          void qc.invalidateQueries({ queryKey: ['/admin/students'] });
        }}
      />
    )}
    {parents && <ParentTelegramModal studentId={parents.id} name={fullName(parents)} onClose={() => setParents(null)} />}
    </>
  );
}
