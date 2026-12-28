'use client';

import Link from 'next/link';
import {
  formatDateOnly,
  formatSum,
  GROUP_STATUSES,
  groupCreateSchema,
  groupUpdateSchema,
  toDateInput,
  todayTashkent,
  uz,
  type Course,
  type GroupRow,
  type Room,
  type TeacherRow,
} from '@edex/shared';
import { CrudPage } from '@/components/crud-page';
import type { FieldDef } from '@/components/entity-form';
import { groupStatusTone } from '@/components/group/members';
import { Badge } from '@/components/ui';
import { enumOptions, fullName, useAll } from '@/lib/options';

const f = uz.fields;
const statusOptions = enumOptions(GROUP_STATUSES, uz.groupStatus);
/** Muzlatish — guruh sahifasida, sababi bilan */
const formStatusOptions = statusOptions.filter((o) => o.value !== 'FROZEN');

export default function GroupsPage() {
  const courses = useAll<Course>('/admin/courses');
  const teachers = useAll<TeacherRow>('/admin/teachers', '&assistant=0');
  const assistants = useAll<TeacherRow>('/admin/teachers', '&assistant=1');
  const rooms = useAll<Room>('/admin/rooms');

  const courseOptions = (courses.data ?? []).map((c) => ({ value: c.id, label: c.name }));
  const teacherOptions = (teachers.data ?? []).map((t) => ({ value: t.id, label: fullName(t) }));
  const roomOptions = (rooms.data ?? []).map((r) => ({ value: r.id, label: r.name }));
  const assistantOptions = (assistants.data ?? []).map((t) => ({ value: t.id, label: fullName(t) }));

  const fields: FieldDef[] = [
    { name: 'name', label: f.name, placeholder: 'DS-2' },
    { name: 'courseId', label: f.course, type: 'select', options: courseOptions },
    { name: 'teacherId', label: f.teacher, type: 'select', options: teacherOptions },
    { name: 'roomId', label: f.room, type: 'select', options: roomOptions },
    ...(assistantOptions.length ? [{ name: 'assistantIds', label: uz.assistant.assistants, type: 'checklist' as const, options: assistantOptions }] : []),
    { name: 'monthlyPrice', label: f.monthlyPrice, type: 'money', hint: f.monthlyPriceHint },
    { name: 'startDate', label: f.startDate, type: 'date' },
    { name: 'endDate', label: f.endDate, type: 'date' },
    { name: 'status', label: f.status, type: 'select', options: formStatusOptions, when: (v) => v.status !== 'FROZEN' },
  ];

  return (
    <CrudPage<GroupRow>
      iconActions
      title={uz.nav.groups}
      createLabel={uz.admin.newGroup}
      endpoint="/admin/groups"
      fields={fields}
      createSchema={groupCreateSchema}
      updateSchema={groupUpdateSchema}
      defaults={{ status: 'ACTIVE', startDate: todayTashkent() }}
      filters={[
        { name: 'courseId', label: f.course, options: courseOptions },
        { name: 'teacherId', label: f.teacher, options: teacherOptions },
        { name: 'status', label: f.status, options: statusOptions },
      ]}
      toForm={(g) => ({
        name: g.name,
        courseId: g.courseId ?? '',
        teacherId: g.teacherId ?? '',
        roomId: g.roomId ?? '',
        assistantIds: g.assistants?.map((a) => a.user.id) ?? [],
        monthlyPrice: String(g.monthlyPrice),
        startDate: toDateInput(g.startDate),
        endDate: toDateInput(g.endDate),
        status: g.status,
      })}
      columns={[
        {
          label: f.name,
          render: (g) => (
            <Link href={`/admin/groups/${g.id}`} className="font-medium whitespace-nowrap text-brand-700 hover:underline">
              {g.name}
            </Link>
          ),
        },
        { label: f.course, render: (g) => (g.course?.name ?? uz.lms.noCourse) },
        { label: f.teacher, render: (g) => fullName(g.teacher) },
        { label: f.room, render: (g) => g.room?.name ?? uz.common.none },
        { label: f.studentsCount, render: (g) => (
            <span className="flex flex-wrap items-center gap-1.5">
              {g._count.students}
              {!!g.students?.length && <Badge tone="brand">{uz.freeze.pendingShort(g.students.length)}</Badge>}
            </span>
          ),
        },
        { label: f.monthlyPrice, render: (g) => formatSum(g.monthlyPrice), className: 'whitespace-nowrap' },
        { label: f.startDate, render: (g) => formatDateOnly(g.startDate), className: 'whitespace-nowrap' },
        {
          label: f.status,
          render: (g) => <Badge tone={groupStatusTone[g.status]}>{uz.groupStatus[g.status]}</Badge>,
        },
      ]}
    />
  );
}
