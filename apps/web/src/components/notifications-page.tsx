'use client';

import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellOff, CheckCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formatDateTimeTashkent, uz, type NotificationData, type NotificationKind, type NotificationList, type Role, type AuthUser } from '@edex/shared';
import { canOpen } from '@/lib/admin-pages';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Pagination } from './pagination';
import { Button, Card, cx, EmptyState, ErrorText, PageHeader, Skeleton, Toggle } from './ui';
import { toast } from '@/components/feedback';

const t = uz.notify;

/** Rolga qarab sozlanadigan turlar (o'quvchida sozlama yo'q — muhim xabar o'tib ketmasin) */
const KINDS_BY_ROLE: Record<Exclude<Role, 'STUDENT'>, NotificationKind[]> = {
  ADMIN: ['CHAT', 'ORDER'],
  TEACHER: ['CHAT', 'TASK', 'LESSON_REMINDER', 'SCHEDULE', 'SALARY', 'EXAM'],
};

export function hrefFor(user: AuthUser, d: NotificationData | null): string {
  const { role } = user;
  const base = role.toLowerCase();
  if (!d) return `/${base}/notifications`;
  switch (d.screen) {
    case 'chat':
      return `/${base}/chat${d.id ? `?id=${d.id}` : ''}`;
    case 'group':
    case 'foundation':
      if (d.id === 'me') return '/student/foundation'; // guruhsiz imtihon
      return d.id ? `/${base}/groups/${d.id}${d.tab ? `?tab=${d.tab}` : ''}` : `/${base}`;
    case 'salary':
      return '/teacher/salary';
    case 'coins':
      return '/student/coins';
    case 'orders':
      return role === 'ADMIN' ? '/admin/shop-orders' : '/student/coins';
    case 'finance':
      return '/student/finance';
    case 'tasks':
      return role === 'ADMIN' && canOpen(user, '/admin/tasks') ? '/admin/tasks' : `/${base}`;
    case 'leads':
      return `/admin/leads${d.id ? `?open=${d.id}` : ''}`;
    case 'exam':
      return role === 'ADMIN' ? '/admin/exams' : d.id ? `/${base}/exams/${d.id}` : `/${base}/exams`;
  }
}

/** 1-sahifa — menyudagi son va tepadan chiqadigan xabar uchun ham (shell) */
export const useNotifications = (enabled = true, page = 1) =>
  useQuery({
    queryKey: ['/me/notifications', page],
    queryFn: () => api.get<NotificationList>(`/me/notifications?page=${page}`),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
    enabled,
  });

export function NotificationsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const q = useNotifications(true, page);
  const settings = useQuery({ queryKey: ['/me/notification-settings'], queryFn: () => api.get<{ muted: NotificationKind[] }>('/me/notification-settings'), enabled: !!user && user.role !== 'STUDENT' });
  const refresh = () => qc.invalidateQueries({ queryKey: ['/me/notifications'] });
  if (!user) return null;

  const toggle = async (kind: NotificationKind) => {
    const muted = new Set(settings.data?.muted ?? []);
    if (muted.has(kind)) muted.delete(kind);
    else muted.add(kind);
    await api.put('/me/notification-settings', { muted: [...muted] }).catch(toast.error);
    qc.invalidateQueries({ queryKey: ['/me/notification-settings'] });
  };

  return (
    <>
      <PageHeader
        title={t.title}
        actions={
          q.data && q.data.unread > 0 ? (
            <Button variant="secondary" onClick={() => api.post('/me/notifications/read', {}).then(refresh)}>
              <CheckCheck className="size-4" aria-hidden />
              {t.readAll}
            </Button>
          ) : undefined
        }
      />
      <div className={cx('grid grid-cols-1 gap-4', user.role !== 'STUDENT' && 'lg:grid-cols-[1fr_300px]')}>
        <div>
          <div className="space-y-2">
            <ErrorText>{q.error?.message}</ErrorText>
            {q.isLoading && <Skeleton kind="rows" />}
            {q.data?.items.length === 0 && <EmptyState icon={BellOff} text={t.empty} />}
            {q.data?.items.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={async () => {
                  if (!n.readAt) await api.post('/me/notifications/read', { ids: [n.id] }).catch(() => undefined);
                  refresh();
                  router.push(hrefFor(user, n.data));
                }}
                className={cx(
                  'block w-full rounded-xl p-4 text-left ring-1 transition-colors',
                  n.readAt ? 'bg-white ring-sand-200 hover:bg-sand-50' : 'bg-brand-50 ring-brand-500',
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold">{n.title}</div>
                    <div className="text-sm text-ink-soft">{n.body}</div>
                  </div>
                  <span className="shrink-0 text-xs text-ink-muted">{formatDateTimeTashkent(n.createdAt)}</span>
                </div>
              </button>
            ))}
          </div>
          {q.data && <Pagination page={page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />}
        </div>
        {user.role !== 'STUDENT' && (
          <Card className="h-fit">
            <h2 className="mb-2 font-semibold">{t.settings}</h2>
            {KINDS_BY_ROLE[user.role].map((k) => (
              <Toggle key={k} label={t.kind[k]} checked={!(settings.data?.muted ?? []).includes(k)} onChange={() => toggle(k)} />
            ))}
            <p className="mt-2 text-xs text-ink-muted">{t.settingsHint}</p>
          </Card>
        )}
      </div>
    </>
  );
}
