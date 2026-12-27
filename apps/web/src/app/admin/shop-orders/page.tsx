'use client';

import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { PackageCheck, X } from 'lucide-react';
import { useState } from 'react';
import { formatDateTimeTashkent, SHOP_ORDER_STATUSES, toQuery, uz, type Paginated, type ShopOrderRow } from '@edex/shared';
import { Badge, Button, ErrorText, PageHeader, Select, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { confirmDialog, toast } from '@/components/feedback';

const t = uz.shop;
const TONE = { PENDING: 'amber', DELIVERED: 'green', CANCELLED: 'slate' } as const;

export default function ShopOrdersPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('PENDING');
  const q = useQuery({
    queryKey: ['/admin/coins/shop/orders', status],
    queryFn: () => api.get<Paginated<ShopOrderRow>>(`/admin/coins/shop/orders${toQuery({ status, pageSize: 100 })}`),
    placeholderData: keepPreviousData,
  });
  const act = async (id: string, action: 'deliver' | 'cancel') => {
    if (action === 'cancel' && !(await confirmDialog({ message: t.confirmCancel, tone: 'danger', confirmLabel: uz.common.yes }))) return;
    await api.post(`/admin/coins/shop/orders/${id}/${action}`).catch(toast.error);
    qc.invalidateQueries({ queryKey: ['/admin/coins/shop/orders'] });
  };

  return (
    <>
      <PageHeader title={t.orders} />
      <Select className="mb-3 sm:max-w-48" aria-label={uz.fields.status} value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">
          {uz.fields.status}: {uz.common.all}
        </option>
        {SHOP_ORDER_STATUSES.map((s) => (
          <option key={s} value={s}>
            {uz.orderStatus[s]}
          </option>
        ))}
      </Select>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton />}
      {q.data?.items.length === 0 && <p className="text-sm text-sand-500">{t.noOrders}</p>}
      <ul className="divide-y divide-sand-100 rounded-(--radius-card) bg-white ring-1 ring-sand-200">
        {q.data?.items.map((o) => (
          <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
            <div>
              <div className="font-medium">
                {o.itemName} · {uz.coins.coin(o.price)}
              </div>
              <div className="text-xs text-ink-muted">
                {o.student && fullName(o.student)} · {formatDateTimeTashkent(o.createdAt)}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={TONE[o.status]}>{uz.orderStatus[o.status]}</Badge>
              {o.status === 'PENDING' && (
                <>
                  <Button size="sm" onClick={() => act(o.id, 'deliver')}>
                    <PackageCheck className="size-4" aria-hidden />
                    {t.deliver}
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => act(o.id, 'cancel')}>
                    <X className="size-4" aria-hidden />
                    {t.cancel}
                  </Button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
