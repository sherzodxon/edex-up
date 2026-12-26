'use client';

import { Ban, ChevronLeft, ChevronRight, KeyRound, LoaderCircle, Pencil, Plus, Trash2, type LucideIcon } from 'lucide-react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { ZodTypeAny } from 'zod';
import { toQuery, uz, type Paginated } from '@edex/shared';
import { api } from '@/lib/api';
import { useDebounced } from '@/lib/use-debounced';
import { EntityForm, type FieldDef, type FormValues, type Option } from './entity-form';
import { PasswordModal, type IssuedPassword } from './password-modal';
import { Badge, Button, EmptyState, Input, Modal, PageHeader, Select } from './ui';
import { ask, promptDialog, toast } from '@/components/feedback';

export type Column<T> = { label: string; render: (row: T) => React.ReactNode; className?: string };
/** month — input[type=month] (YYYY-MM) */
export type FilterDef = { name: string; label: string; options?: Option[]; type?: 'select' | 'month' };

type Props<T extends { id: string }> = {
  title: string;
  /** bo'sh ro'yxat rasmi ustidagi ikonka */
  emptyIcon?: LucideIcon;
  createLabel: string;
  endpoint: string;
  columns: Column<T>[];
  fields: FieldDef[];
  createSchema: ZodTypeAny;
  /** ledger bo'lsa kerak emas */
  updateSchema?: ZodTypeAny;
  toForm?: (row: T) => FormValues;
  defaults?: FormValues;
  filters?: FilterDef[];
  /** O'quvchi/ustoz: "Parolni tiklash" tugmasi */
  canResetPassword?: boolean;
  /** Moliya yozuvlari: tahrirlash/o'chirish yo'q, faqat "Bekor qilish" (POST :id/void) */
  ledger?: boolean;
  /** false — «Bekor qilish» tugmasi yo'q (ruxsat yetmaydi) */
  canVoid?: boolean;
  /** Boshlang'ich filtr qiymatlari (masalan joriy oy) */
  initialFilters?: Record<string, string>;
  /** Ro'yxat ustidagi qo'shimcha tugmalar */
  headerActions?: React.ReactNode;
  /** Qator uchun qo'shimcha tugmalar */
  rowActions?: (row: T) => React.ReactNode;
  /** amallar ko'p: jadvalda faqat ikonkalar (matni title'da), aks holda oxirgilari ekrandan chiqib ketadi */
  iconActions?: boolean;
  /** Yangi yozuv saqlangach (masalan chek oynasini ochish) */
  onCreated?: (row: T) => void;
  /** Yaratilgandan keyin bir marta ko'rsatiladigan qiymat oynasi sarlavhasi/izohi (standart: parol) */
  issuedTitle?: string;
  issuedNotice?: string;
  /** Javobdagi `sum` (bekor qilinmaganlar jami) ko'rsatiladi */
  showSum?: (sum: number) => React.ReactNode;
};

const PAGE_SIZE = 20;

/** Umumiy ro'yxat sahifasi: qidiruv, filtr, pagination, yaratish/tahrirlash/o'chirish. */
export function CrudPage<T extends { id: string }>(p: Props<T>) {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const q = useDebounced(search);
  const [filters, setFilters] = useState<Record<string, string>>(p.initialFilters ?? {});
  // havoladagi filtr (?status=ACTIVE, ?month=2026-12, ?q=ism): bosh sahifa kartalari shunday ochadi
  const names = p.filters?.map((f) => f.name).join();
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSearch((old) => params.get('q') ?? old);
    const asked = [...params].filter(([k]) => names?.split(',').includes(k));
    if (asked.length) setFilters((old) => ({ ...old, ...Object.fromEntries(asked) }));
  }, [names]);
  const [editing, setEditing] = useState<T | 'new' | null>(null);
  // telefonda: qator bosilsa barcha ustunlar va amallar shu oynada
  const [viewing, setViewing] = useState<T | null>(null);
  const [issued, setIssued] = useState<IssuedPassword | null>(null);

  const list = useQuery({
    queryKey: [p.endpoint, { page, q, ...filters }],
    queryFn: () => api.get<Paginated<T> & { sum?: number }>(p.endpoint + toQuery({ page, pageSize: PAGE_SIZE, q, ...filters })),
    placeholderData: keepPreviousData,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: [p.endpoint] });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`${p.endpoint}/${id}`),
    onSuccess: () => {
      toast.success(uz.common.deleted);
      refresh();
    },
    onError: toast.error,
  });
  const voidRow = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api.post(`${p.endpoint}/${id}/void`, { reason }),
    onSuccess: () => {
      toast.success(uz.common.done);
      refresh();
    },
    onError: toast.error,
  });
  const askVoid = async (id: string) => {
    const reason = await promptDialog({ title: uz.finance.voidReason, required: true, tone: 'danger', confirmLabel: uz.common.yes });
    if (reason) voidRow.mutate({ id, reason });
  };
  const reset = useMutation({
    mutationFn: (id: string) => api.post<IssuedPassword>(`/admin/users/${id}/reset-password`),
    onSuccess: setIssued,
    onError: toast.error,
  });

  async function save(data: unknown) {
    type Saved = { password?: string; phone?: string | null; username?: string | null };
    const res =
      editing === 'new'
        ? await api.post<Saved>(p.endpoint, data)
        : await api.patch<Saved>(`${p.endpoint}/${(editing as T).id}`, data);
    setEditing(null);
    refresh();
    if (editing === 'new') p.onCreated?.(res as unknown as T);
    if (!res.password) toast.success(uz.common.saved);
    if (res.password) setIssued({ login: res.phone ?? res.username ?? null, password: res.password });
  }

  const data = list.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  /** Qator amallari (jadvalda ixcham, «Batafsil» oynasida matn bilan) */
  const actions = (row: T) => (
    <>
      {p.rowActions?.(row)}
      {p.canResetPassword && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => ask(uz.admin.confirmReset, () => reset.mutate(row.id), { title: uz.common.confirmTitle, tone: 'primary', confirmLabel: uz.common.yes })}
        >
          <KeyRound className="size-3.5" aria-hidden />
          {uz.admin.resetPassword}
        </Button>
      )}
      {p.ledger ? (
        'voidedAt' in row && row.voidedAt ? (
          <Badge tone="red">{uz.finance.voided}</Badge>
        ) : p.canVoid === false ? null : (
          <Button size="sm" variant="danger" onClick={() => askVoid(row.id)}>
            <Ban className="size-3.5" aria-hidden />
            {uz.finance.void}
          </Button>
        )
      ) : (
        <>
          <Button size="sm" variant="secondary" onClick={() => setEditing(row)}>
            <Pencil className="size-3.5" aria-hidden />
            {uz.common.edit}
          </Button>
          <Button
            size="sm"
            variant="danger"
              onClick={() => ask(uz.common.confirmDelete, () => remove.mutate(row.id))}
          >
            <Trash2 className="size-3.5" aria-hidden />
            {uz.common.delete}
          </Button>
        </>
      )}
    </>
  );

  return (
    <>
      <PageHeader
        title={p.title}
        actions={
          <>
            {p.headerActions}
            <Button onClick={() => setEditing('new')}><Plus className="size-4" aria-hidden />{p.createLabel}</Button>
          </>
        }
      />

      <div className="mb-3 flex flex-wrap gap-2">
        <Input
          className="sm:max-w-xs"
          placeholder={uz.common.search}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        {p.filters?.map((f) =>
          f.type === 'month' ? (
            <Input
              key={f.name}
              type="month"
              className="sm:max-w-44"
              aria-label={f.label}
              value={filters[f.name] ?? ''}
              onChange={(e) => {
                setFilters({ ...filters, [f.name]: e.target.value });
                setPage(1);
              }}
            />
          ) : (
          <Select
            key={f.name}
            className="sm:max-w-48"
            aria-label={f.label}
            value={filters[f.name] ?? ''}
            onChange={(e) => {
              setFilters({ ...filters, [f.name]: e.target.value });
              setPage(1);
            }}
          >
            <option value="">
              {f.label}: {uz.common.all}
            </option>
            {f.options?.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
          ),
        )}
      </div>
      {p.showSum && data?.sum !== undefined && <div className="mb-3">{p.showSum(data.sum)}</div>}

      <div className="overflow-x-auto rounded-(--radius-card) bg-white ring-1 ring-sand-200">
        {/* telefonda: faqat asosiy 2 ustun, qolgani «Batafsil» oynasida — gorizontal scroll yo'q */}
        <ul className="divide-y divide-sand-100 sm:hidden">
          {data?.items.map((row) => (
            <li key={row.id}>
              <div
                role="button"
                tabIndex={0}
                onClick={(e) => !(e.target as HTMLElement).closest('a,button') && setViewing(row)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget && (e.preventDefault(), setViewing(row))}
                className={`flex cursor-pointer items-center gap-3 px-4 py-3 text-sm active:bg-sand-50 ${
                  'voidedAt' in row && row.voidedAt ? 'text-sand-400 line-through' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{p.columns[0]?.render(row)}</div>
                  {p.columns[1] && <div className="mt-0.5 truncate text-xs text-sand-500">{p.columns[1].render(row)}</div>}
                </div>
                <ChevronRight className="size-4 shrink-0 text-sand-400" aria-label={uz.common.details} />
              </div>
            </li>
          ))}
        </ul>
        <table className="hidden w-full min-w-[640px] text-left text-sm sm:table">
          <thead className="border-b border-sand-200 bg-sand-50 text-xs text-sand-500 uppercase">
            <tr>
              {p.columns.map((c) => (
                <th key={c.label} className={`px-4 py-3 font-medium ${c.className ?? ''}`}>
                  {c.label}
                </th>
              ))}
              <th className="px-4 py-3 text-right font-medium">{uz.common.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand-100">
            {data?.items.map((row) => (
              <tr
                key={row.id}
                className={'voidedAt' in row && row.voidedAt ? 'text-sand-400 line-through' : 'hover:bg-sand-50'}
                title={'voidReason' in row && row.voidReason ? String(row.voidReason) : undefined}
              >
                {p.columns.map((c) => (
                  <td key={c.label} className={`px-4 py-3 ${c.className ?? ''}`}>
                    {c.render(row)}
                  </td>
                ))}
                <td className="px-4 py-3">
                  <div className={`flex justify-end gap-1 ${p.iconActions ? 'icon-only' : ''}`}>{actions(row)}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {(list.isLoading || data?.items.length === 0) && (
          list.isLoading ? (
            <p className="p-6 text-center"><LoaderCircle className="mx-auto size-5 animate-spin text-brand-600" aria-label={uz.common.loading} /></p>
          ) : (
            <EmptyState bare small icon={p.emptyIcon} text={search ? uz.common.nothingFound : uz.common.empty} />
          )
        )}
        {list.error && <p className="p-6 text-center text-sm text-alert-600">{list.error.message}</p>}
      </div>

      {data && data.total > 0 && (
        <div className="mt-3 flex items-center justify-between text-sm text-sand-500">
          <span>{uz.common.pageOf(page, pages, data.total)}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              <ChevronLeft className="size-4" aria-hidden />
              {uz.common.prev}
            </Button>
            <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              {uz.common.next}
              <ChevronRight className="size-4" aria-hidden />
            </Button>
          </div>
        </div>
      )}

      {viewing && (
        <Modal title={uz.common.details} onClose={() => setViewing(null)}>
          <dl className="divide-y divide-sand-100 text-sm">
            {p.columns.map((c) => (
              <div key={c.label} className="flex items-start justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-sand-500">{c.label}</dt>
                <dd className="min-w-0 text-right break-words">{c.render(viewing)}</dd>
              </div>
            ))}
          </dl>
          {/* amal o'z oynasini ochishidan oldin bu oyna yopiladi */}
          <div className="keep-labels mt-4 flex flex-wrap justify-end gap-2" onClickCapture={() => setViewing(null)}>
            {actions(viewing)}
          </div>
        </Modal>
      )}
      {editing && (
        <EntityForm
          title={editing === 'new' ? p.createLabel : uz.common.edit}
          fields={p.fields}
          isEdit={editing !== 'new'}
          initial={editing === 'new' ? (p.defaults ?? {}) : (p.toForm?.(editing) ?? {})}
          schema={editing === 'new' ? p.createSchema : (p.updateSchema ?? p.createSchema)}
          onSubmit={save}
          onClose={() => setEditing(null)}
        />
      )}
      {issued && <PasswordModal value={issued} title={p.issuedTitle} notice={p.issuedNotice} onClose={() => setIssued(null)} />}
    </>
  );
}
