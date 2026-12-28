import { STUDENT_STATUSES, toDateInput, uz, type StudentRow } from '@edex/shared';
import { enumOptions } from '@/lib/options';
import type { FieldDef } from '../entity-form';

const f = uz.fields;
export const studentStatusOptions = enumOptions(STUDENT_STATUSES, uz.studentStatus);
/** Holat formada o'zgarmaydi: ketish — «Ketdi», muzlatish — guruh sahifasida (sabab majburiy). Faqat ketgan o'quvchini qaytarish mumkin. */
const returnOptions = studentStatusOptions.filter((o) => o.value !== 'FROZEN');
export const studentStatusTone = { ACTIVE: 'green', FROZEN: 'amber', LEFT: 'slate' } as const;

export const studentFields: FieldDef[] = [
  { name: 'firstName', label: f.firstName },
  { name: 'lastName', label: f.lastName },
  { name: 'phone', label: f.phone, type: 'tel', placeholder: '+998 90 123 45 67' },
  { name: 'password', label: f.password, type: 'password', hint: f.passwordHint, createOnly: true },
  { name: 'birthDate', label: f.birthDate, type: 'date' },
  { name: 'parentName', label: f.parentName },
  { name: 'parentPhone', label: f.parentPhone, type: 'tel' },
  { name: 'status', label: f.status, type: 'select', options: returnOptions, when: (v) => !!v.wasLeft },
  { name: 'note', label: f.note, type: 'textarea' },
  { name: 'isActive', label: f.isActive, type: 'checkbox', editOnly: true },
];

export const studentToForm = (s: StudentRow) => ({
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
});
