'use client';

import {
  COURSE_LANGUAGES,
  COURSE_TYPES,
  courseCreateSchema,
  courseUpdateSchema,
  EXAM_TYPES,
  FOUNDATION_TRACKS,
  formatSum,
  uz,
  type Course,
} from '@edex/shared';
import { NotebookText } from 'lucide-react';
import Link from 'next/link';
import { CrudPage } from '@/components/crud-page';
import type { FieldDef } from '@/components/entity-form';
import { Badge } from '@/components/ui';
import { enumOptions } from '@/lib/options';

const f = uz.fields;

const fields: FieldDef[] = [
  { name: 'name', label: f.name },
  { name: 'type', label: f.type, type: 'select', options: enumOptions(COURSE_TYPES, uz.courseType) },
  { name: 'examType', label: f.examType, type: 'select', options: enumOptions(EXAM_TYPES, uz.examType) },
  { name: 'monthlyPrice', label: f.monthlyPrice, type: 'money' },
  { name: 'language', label: f.courseLanguage, type: 'select', options: enumOptions(COURSE_LANGUAGES, uz.courseLanguage), hint: f.courseLanguageHint },
  { name: 'foundationTrack', label: f.foundationTrack, type: 'select', options: enumOptions(FOUNDATION_TRACKS, uz.foundation.section), hint: f.foundationTrackHint, when: (v) => v.type === 'COMPUTER' && !v.isFoundation },
  { name: 'isFoundation', label: f.isFoundation, type: 'checkbox', hint: f.isFoundationHint },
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
      rowActions={(c) => (
        <Link
          href={`/admin/courses/${c.id}/plan`}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"
        >
          <NotebookText className="size-3.5" aria-hidden />
          {uz.plan.open}
        </Link>
      )}
      toForm={(c) => ({ name: c.name, type: c.type, examType: c.examType, monthlyPrice: String(c.monthlyPrice), language: c.language ?? '', isFoundation: c.isFoundation, foundationTrack: c.foundationTrack ?? '', isActive: c.isActive })}
      columns={[
        { label: f.name, render: (c) => (
            <span className="inline-flex flex-wrap items-center gap-2 font-medium">
              {c.name}
              {c.foundationTrack && !c.isFoundation && <Badge tone="amber">{f.foundationTrack}</Badge>}
            </span>
          ) },
        { label: f.type, render: (c) => uz.courseType[c.type] },
        { label: f.examType, render: (c) => (c.isFoundation ? <Badge tone="brand">{uz.foundation.title}</Badge> : uz.examType[c.examType]) },
        { label: f.monthlyPrice, render: (c) => formatSum(c.monthlyPrice), className: 'whitespace-nowrap' },
        {
          label: f.status,
          render: (c) => <Badge tone={c.isActive ? 'green' : 'slate'}>{c.isActive ? uz.common.active : uz.common.inactive}</Badge>,
        },
      ]}
    />
  );
}
