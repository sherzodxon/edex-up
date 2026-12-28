'use client';

import Link from 'next/link';
import { z } from 'zod';
import {
  chargeCreateSchema,
  formatSum,
  PAYMENT_METHODS,
  paymentCreateSchema,
  uz,
  type StudentRow,
} from '@edex/shared';
import { enumOptions, useAll } from './options';

export const methodOptions = enumOptions(PAYMENT_METHODS, uz.paymentMethod);

/** Bitta select: "O'quvchi — guruh" juftligi (value "studentId|groupId") → API maydonlari. */
const membership = z.object({ membership: z.string({ error: uz.errors.required }).min(1, uz.errors.required) }).passthrough();
const split = ({ membership: m, ...rest }: { membership: string; [k: string]: unknown }) => {
  const [studentId, groupId] = m.split('|');
  return { ...rest, studentId, groupId };
};
export const paymentFormSchema = membership.transform(split).pipe(paymentCreateSchema);
export const chargeFormSchema = membership.transform(split).pipe(chargeCreateSchema);

/** O'quvchilarning hozirgi guruhlari bo'yicha variantlar. */
export function useMembershipOptions() {
  const students = useAll<StudentRow>('/admin/students');
  return (students.data ?? []).flatMap((s) =>
    s.studentGroups.map((g) => ({ value: `${s.id}|${g.group.id}`, label: `${s.firstName} ${s.lastName} — ${g.group.name}` })),
  );
}

export function SumLine({ sum }: { sum: number }) {
  return (
    <p className="text-sm text-ink-muted">
      {uz.finance.total}: <b className="text-ink">{formatSum(sum)}</b>
    </p>
  );
}

export function StudentLink({ id, name }: { id: string | null; name: string }) {
  return id ? (
    <Link href={`/admin/students/${id}?tab=finance`} className="font-medium text-brand-700 hover:underline">
      {name}
    </Link>
  ) : (
    <span>{name}</span>
  );
}

/** Balans: manfiy — qizil (qarz), aks holda yashil */
export function Balance({ value }: { value: number }) {
  return <b className={value < 0 ? 'text-alert-600' : 'text-brand-700'}>{formatSum(value)}</b>;
}
