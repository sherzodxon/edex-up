'use client';

import {
  COURSE_TYPES,
  courseCreateSchema,
  courseUpdateSchema,
  EXAM_TYPES,
  formatSum,
  uz,
  type Course,
} from '@edex/shared';
import { CrudPage } from '@/components/crud-page';
import type { FieldDef } from '@/components/entity-form';
import { Badge } from '@/components/ui';
import { enumOptions } from '@/lib/options';

const f = uz.fields;

const fields: FieldDef[] = [
  { name: 'name', label: f.name },
  { name: 'type', label: f.type, type: 'select', options: enumOptions(COURSE_TYPES, uz.courseType) },
  { name: 'examType', label: f.examType, type: 'select', options: enumOptions(EXAM_TYPES, uz.examType) },
  { name: 'monthlyPrice', label: f.monthlyPrice, type: 'number' },
  { name: 'isActive', label: f.isActive, type: 'checkbox' },
];

export default function CoursesPage() {
  return (
    <CrudPage<Course>
      title={uz.nav.courses}
      createLabel={uz.admin.newCourse}
      endpoint="/admin/courses"
      fields={fields}
      createSchema={courseCreateSchema}
      updateSchema={courseUpdateSchema}
      defaults={{ isActive: true }}
      toForm={(c) => ({ name: c.name, type: c.type, examType: c.examType, monthlyPrice: String(c.monthlyPrice), isActive: c.isActive })}
      columns={[
        { label: f.name, render: (c) => <span className="font-medium">{c.name}</span> },
        { label: f.type, render: (c) => uz.courseType[c.type] },
        { label: f.examType, render: (c) => uz.examType[c.examType] },
        { label: f.monthlyPrice, render: (c) => formatSum(c.monthlyPrice), className: 'whitespace-nowrap' },
        {
          label: f.status,
          render: (c) => <Badge tone={c.isActive ? 'green' : 'slate'}>{c.isActive ? uz.common.active : uz.common.inactive}</Badge>,
        },
      ]}
    />
  );
}
