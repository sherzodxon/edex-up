import { LEAD_SOURCES, toDateInput, uz, type LeadRow } from '@edex/shared';
import type { FieldDef, FormValues, Option } from '../entity-form';
import { enumOptions } from '@/lib/options';

export const LEADS_KEY = '/admin/leads';
export const sourceOptions = enumOptions(LEAD_SOURCES, uz.leads.sources);
/** Familiyasi yozilmagan lid ham bo'ladi */
export const leadName = (l: { firstName: string; lastName: string }) => `${l.firstName} ${l.lastName}`.trim();

export const leadFields = (courses: Option[]): FieldDef[] => [
  { name: 'firstName', label: uz.fields.firstName },
  { name: 'lastName', label: uz.fields.lastName },
  { name: 'phone', label: uz.fields.phone, type: 'tel', placeholder: '+998 90 123 45 67' },
  { name: 'courseId', label: uz.leads.course, type: 'select', options: courses },
  { name: 'source', label: uz.leads.source, type: 'select', options: sourceOptions },
  { name: 'availability', label: uz.leads.availability, placeholder: uz.leads.availabilityHint },
  { name: 'parentName', label: uz.fields.parentName },
  { name: 'parentPhone', label: uz.fields.parentPhone, type: 'tel' },
  { name: 'birthDate', label: uz.fields.birthDate, type: 'date' },
  { name: 'school', label: uz.leads.school },
  { name: 'district', label: uz.leads.district },
  { name: 'note', label: uz.leads.note, type: 'textarea', createOnly: true },
];

export const leadForm = (l: LeadRow): FormValues => ({
  firstName: l.firstName,
  lastName: l.lastName,
  phone: l.phone,
  courseId: l.courseId ?? '',
  source: l.source ?? '',
  availability: l.availability ?? '',
  parentName: l.parentName ?? '',
  parentPhone: l.parentPhone ?? '',
  birthDate: toDateInput(l.birthDate),
  school: l.school ?? '',
  district: l.district ?? '',
});
