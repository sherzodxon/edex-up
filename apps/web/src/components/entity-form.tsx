'use client';

import { useState } from 'react';
import type { ZodTypeAny } from 'zod';
import { ApiError, tashkentLocalToIso, uz } from '@edex/shared';
import { Button, cx, ErrorText, Field, Input, Modal, MoneyInput, Select, SelectRow, Textarea, Toggle } from './ui';

export type Option = { value: string; label: string };

export type FieldDef = {
  name: string;
  label: string;
  /** datetime-local: Tashkent vaqti sifatida kiritiladi, ISO (+05:00) bo'lib yuboriladi */
  /** checklist — bir nechta tanlash (SelectRow), qiymat string[]; hidden — ko'rinmaydi, boshlang'ich qiymati yuboriladi */
  type?: 'text' | 'tel' | 'number' | 'money' | 'password' | 'date' | 'time' | 'datetime-local' | 'month' | 'select' | 'textarea' | 'checkbox' | 'checklist' | 'hidden';
  options?: Option[];
  /** select qiymatini songa aylantirish */
  numeric?: boolean;
  hint?: string;
  placeholder?: string;
  createOnly?: boolean;
  editOnly?: boolean;
  /** boshqa maydon qiymatiga qarab ko'rsatish; bir nomli bir nechta maydondan bittasi ko'rinsin */
  when?: (values: FormValues) => boolean;
  /** tanlanganda boshqa maydonlarni to'ldirish (lavozim → ruxsatlar) */
  fills?: (value: string) => FormValues;
};

export type FormValues = Record<string, string | boolean | string[]>;

/** Forma qiymatlari → API payload. Bo'sh: yaratishda yuborilmaydi, tahrirlashda null (tozalash). */
function toPayload(fields: FieldDef[], values: FormValues, isEdit: boolean) {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = values[f.name];
    if (f.type === 'checkbox') out[f.name] = Boolean(v);
    else if (f.type === 'checklist') out[f.name] = Array.isArray(v) ? v : [];
    else if (f.type === 'hidden') out[f.name] = v;
    else if (v === '' || v === undefined) out[f.name] = isEdit && f.type !== 'number' && f.type !== 'money' ? null : undefined;
    else if (f.type === 'number' || f.type === 'money' || f.numeric) out[f.name] = Number(v);
    else if (f.type === 'datetime-local') out[f.name] = tashkentLocalToIso(String(v));
    else out[f.name] = v;
  }
  return out;
}

const firstErrors = (e: Record<string, string[] | undefined>) =>
  Object.fromEntries(Object.entries(e).map(([k, v]) => [k, v?.[0] ?? '']));

export function EntityForm({
  title,
  fields,
  initial,
  schema,
  isEdit = false,
  onSubmit,
  onClose,
}: {
  title: string;
  fields: FieldDef[];
  initial: FormValues;
  schema: ZodTypeAny;
  isEdit?: boolean;
  onSubmit: (data: unknown) => Promise<unknown>;
  onClose: () => void;
}) {
  const [values, setValues] = useState<FormValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const visible = fields.filter((f) => (isEdit ? !f.createOnly : !f.editOnly) && (!f.when || f.when(values)));
  const set = (name: string, v: string | boolean | string[]) => setValues((s) => ({ ...s, [name]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(undefined);
    const parsed = schema.safeParse(toPayload(visible, values, isEdit));
    if (!parsed.success) {
      const flat = parsed.error.flatten();
      setErrors(firstErrors(flat.fieldErrors));
      if (flat.formErrors[0]) setFormError(flat.formErrors[0]);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await onSubmit(parsed.data);
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        if (err.details) setErrors(firstErrors(err.details));
      } else setFormError(uz.errors.unknown);
    } finally {
      setBusy(false);
    }
  }

  // ko'p maydonli formalar ikki ustunda — oyna keng, scroll kam
  const twoCol = visible.filter((f) => f.type !== 'hidden').length > 4;
  const span = (f: FieldDef) => twoCol && (f.type === 'textarea' || f.type === 'checkbox' || f.type === 'checklist') && 'md:col-span-2';
  return (
    <Modal title={title} onClose={onClose} wide={twoCol}>
      <form onSubmit={submit} className={cx('grid gap-x-5 gap-y-3', twoCol && 'md:grid-cols-2')} noValidate>
        {visible.map((f) => {
          const v = values[f.name] ?? '';
          if (f.type === 'hidden') return null;
          if (f.type === 'checklist') {
            const sel = new Set(Array.isArray(v) ? v : []);
            return (
              <div key={f.name} className={cx(span(f) || undefined)}>
                <Field label={f.label} error={errors[f.name]} hint={f.hint}>
                  <span className="grid gap-1.5 sm:grid-cols-2">
                    {f.options?.map((o) => (
                      <SelectRow
                        key={o.value}
                        selected={sel.has(o.value)}
                        onToggle={() => set(f.name, sel.has(o.value) ? [...sel].filter((x) => x !== o.value) : [...sel, o.value])}
                      >
                        {o.label}
                      </SelectRow>
                    ))}
                  </span>
                </Field>
              </div>
            );
          }
          if (f.type === 'checkbox')
            return (
              <div key={f.name} className={cx('rounded-xl bg-sand-50 px-3 ring-1 ring-sand-200', span(f))}>
                <Toggle label={f.label} description={f.hint} checked={Boolean(v)} onChange={(x) => set(f.name, x)} />
              </div>
            );
          return (
            <div key={f.name} className={cx(span(f) || undefined)}>
            <Field label={f.label} error={errors[f.name]} hint={f.hint}>
              {f.type === 'money' ? (
                <MoneyInput placeholder={f.placeholder} value={String(v)} onValue={(x) => set(f.name, x)} />
              ) : f.type === 'select' ? (
                <Select value={String(v)} onChange={(e) => setValues((s) => ({ ...s, [f.name]: e.target.value, ...f.fills?.(e.target.value) }))}>
                  <option value="">{uz.common.none}</option>
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              ) : f.type === 'textarea' ? (
                <Textarea value={String(v)} onChange={(e) => set(f.name, e.target.value)} />
              ) : (
                <Input
                  type={f.type ?? 'text'}
                  inputMode={f.type === 'number' ? 'numeric' : undefined}
                  placeholder={f.placeholder}
                  value={String(v)}
                  onChange={(e) => set(f.name, e.target.value)}
                />
              )}
            </Field>
            </div>
          );
        })}
        <div className={cx(twoCol && 'md:col-span-2')}>
          <ErrorText>{formError}</ErrorText>
        </div>
        <div className={cx('flex justify-end gap-2 pt-2', twoCol && 'md:col-span-2')}>
          <Button variant="secondary" onClick={onClose}>
            {uz.common.cancel}
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? uz.common.loading : uz.common.save}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
