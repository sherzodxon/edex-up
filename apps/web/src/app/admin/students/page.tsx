'use client';

import { useQueryClient } from '@tanstack/react-query';
import { LogOut, PhoneCall, ScanFace, Send } from 'lucide-react';
import {
  formatDateOnly,
  formatDateTashkent,
  formatPhone,
  MEMBER_STATUSES,
  studentCreateSchema,
  studentUpdateSchema,
  uz,
  type GroupRow,
  type StudentRow,
} from '@edex/shared';
import Link from 'next/link';
import { useState } from 'react';
import { CrudPage } from '@/components/crud-page';
import { FacePhotoModal } from '@/components/face-photo-modal';
import { ParentTelegramModal } from '@/components/parent-telegram-modal';
import { ContactModal } from '@/components/retention/contact-modal';
import { LeaveModal } from '@/components/retention/leave-modal';
import { studentFields, studentStatusOptions, studentStatusTone, studentToForm } from '@/components/student/form';
import { Badge, Button, PersonAvatar } from '@/components/ui';
import { enumOptions, fullName, useAll } from '@/lib/options';

const f = uz.fields;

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
      fields={studentFields}
      createSchema={studentCreateSchema}
      updateSchema={studentUpdateSchema}
      defaults={{ status: 'ACTIVE' }}
      filters={[
        { name: 'groupId', label: f.group, options: (groups.data ?? []).map((g) => ({ value: g.id, label: g.name })) },
        { name: 'status', label: f.status, options: studentStatusOptions },
        { name: 'member', label: uz.freeze.filter, options: enumOptions(MEMBER_STATUSES, uz.memberStatus) },
      ]}
      toForm={studentToForm}
      columns={[
        {
          label: f.fullName,
          render: (s) => (
            <div className="flex items-center gap-3">
              <PersonAvatar name={fullName(s)} src={s.photoPath} onClick={() => setFace(s)} label={uz.face.photo} />
              <div>
                <Link href={`/admin/students/${s.id}`} className="font-medium hover:text-brand-700 hover:underline">
                  {fullName(s)}
                </Link>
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
                <Badge tone={studentStatusTone[s.studentProfile.status]}>{uz.studentStatus[s.studentProfile.status]}</Badge>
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
