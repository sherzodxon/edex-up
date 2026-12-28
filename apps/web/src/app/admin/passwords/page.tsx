'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { Copy, Eye, EyeOff, KeyRound } from 'lucide-react';
import { useState } from 'react';
import { uz, type PasswordList } from '@edex/shared';
import { toast } from '@/components/feedback';
import { EmptyState, ErrorText, Input, PageHeader, Select, Skeleton } from '@/components/ui';
import { Pagination, usePaged } from '@/components/pagination';
import { api } from '@/lib/api';
import { fullName, useAll } from '@/lib/options';

const t = uz.passwords;
const iconBtn = 'grid size-9 shrink-0 place-items-center rounded-lg text-ink-muted transition hover:bg-sand-100 hover:text-ink disabled:opacity-50';

/** O'quvchi va ustozlarning joriy parollari. Parol faqat so'ralganda yuklanadi. */
export default function PasswordsPage() {
  const [role, setRole] = useState('');
  const [groupId, setGroupId] = useState('');
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState<Record<string, string | null>>({});
  const groups = useAll<{ id: string; name: string }>('/admin/groups');
  const q = useQuery({ queryKey: ['/admin/passwords'], queryFn: () => api.get<PasswordList>('/admin/passwords') });
  const load = async (id: string) => (await api.post<{ password: string | null }[]>('/admin/passwords/reveal', { userIds: [id] }))[0].password;
  const reveal = useMutation({
    mutationFn: load,
    onSuccess: (password, id) => setShown((s) => ({ ...s, [id]: password })),
    onError: (e) => toast.error(e),
  });
  const copy = async (id: string, login: string) => {
    try {
      const password = shown[id] ?? (await load(id));
      if (!password) return toast.error(t.broken);
      await navigator.clipboard.writeText(`${login}\n${password}`);
      toast.success(uz.common.copied);
    } catch (e) {
      toast.error(e);
    }
  };
  const hide = (id: string) => setShown(({ [id]: _, ...rest }) => rest);

  const needle = search.trim().toLowerCase();
  const items = (q.data?.items ?? []).filter(
    (u) =>
      (!role || u.role === role) &&
      (!groupId || u.groups.some((g) => g.id === groupId)) &&
      (!needle || `${fullName(u)} ${u.login}`.toLowerCase().includes(needle)),
  );
  const { rows, pager } = usePaged(items, `${role}|${groupId}|${needle}`);

  return (
    <>
      <PageHeader title={t.title} />
      <p className="mb-4 text-sm text-ink-muted">{t.hint}</p>
      <div className="mb-4 grid gap-2 sm:grid-cols-3">
        <Input type="search" aria-label={t.search} placeholder={t.search} value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select aria-label={t.person} value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">{t.all}</option>
          <option value="STUDENT">{t.students}</option>
          <option value="TEACHER">{t.teachers}</option>
        </Select>
        <Select aria-label={uz.gradeLog.group} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
          <option value="">{t.allGroups}</option>
          {groups.data?.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </Select>
      </div>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.data && !q.data.ready && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{t.noKey}</p>}
      {q.isLoading && <Skeleton />}
      {q.data && !items.length && <EmptyState icon={KeyRound} text={t.empty} />}
      {!!items.length && (
        <div className="overflow-hidden rounded-(--radius-card) bg-white ring-1 ring-sand-200">
          <table className="w-full table-fixed text-left text-sm">
            <thead className="border-b border-sand-200 bg-sand-50 text-xs text-sand-500 uppercase">
              <tr>
                <th className="px-4 py-3 font-medium">{t.person}</th>
                <th className="px-4 py-3 font-medium max-sm:hidden">{t.login}</th>
                <th className="px-4 py-3 font-medium">{t.password}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand-100">
              {rows.map((u) => {
                const open = u.id in shown;
                return (
                  <tr key={u.id}>
                    <td className="px-4 py-2.5">
                      <div className="truncate font-medium">{fullName(u)}</div>
                      <div className="truncate font-mono text-xs text-ink-muted sm:hidden">{u.login}</div>
                      <div className="truncate text-xs text-ink-muted">
                        {u.role === 'TEACHER' ? t.teachers : u.groups.map((g) => g.name).join(', ') || uz.common.none}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-mono max-sm:hidden">{u.login}</td>
                    <td className="px-4 py-2.5">
                      {u.saved ? (
                        <div className="flex items-center gap-1">
                          <span className="min-w-0 flex-1 font-mono break-all select-all sm:flex-none sm:basis-40">
                            {open ? (shown[u.id] ?? t.broken) : '••••••••'}
                          </span>
                          <button
                            type="button"
                            className={iconBtn}
                            title={open ? t.hide : t.show}
                            aria-label={open ? t.hide : t.show}
                            disabled={reveal.isPending && reveal.variables === u.id}
                            onClick={() => (open ? hide(u.id) : reveal.mutate(u.id))}
                          >
                            {open ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                          </button>
                          <button type="button" className={iconBtn} title={t.copy} aria-label={t.copy} onClick={() => copy(u.id, u.login)}>
                            <Copy className="size-4" aria-hidden />
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-ink-muted">{t.notSaved}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pagination {...pager} />
    </>
  );
}
