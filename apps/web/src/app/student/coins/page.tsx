'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDateTimeTashkent, uz, type MyCoins, type ShopItem, type ShopOrderRow } from '@edex/shared';
import { Badge, Button, Card, cx, ErrorText, PageHeader, Spinner } from '@/components/ui';
import { api } from '@/lib/api';

const t = uz.coins;
const s = uz.shop;
const TONE = { PENDING: 'amber', DELIVERED: 'green', CANCELLED: 'slate' } as const;

export default function MyCoinsPage() {
  const qc = useQueryClient();
  const coins = useQuery({ queryKey: ['/student/coins'], queryFn: () => api.get<MyCoins>('/student/coins') });
  const items = useQuery({ queryKey: ['/student/shop/items'], queryFn: () => api.get<ShopItem[]>('/student/shop/items') });
  const orders = useQuery({ queryKey: ['/student/shop/orders'], queryFn: () => api.get<ShopOrderRow[]>('/student/shop/orders') });
  const balance = coins.data?.balance ?? 0;

  async function buy(item: ShopItem) {
    if (!confirm(s.confirmBuy(item.name, item.price))) return;
    try {
      await api.post('/student/shop/orders', { itemId: item.id });
      alert(s.bought);
    } catch (e) {
      alert((e as Error).message);
    }
    ['/student/coins', '/student/shop/items', '/student/shop/orders'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  }

  return (
    <>
      <PageHeader title={uz.nav.myCoins} />
      <ErrorText>{coins.error?.message}</ErrorText>
      <Card className="mb-4 flex items-center justify-between bg-brand-50 ring-brand-200">
        <span className="text-sm text-ink-muted">{t.balance}</span>
        <span className="text-3xl font-semibold tracking-tight text-brand-800">{coins.isLoading ? '…' : balance}</span>
      </Card>

      <h2 className="mb-2 font-semibold">{uz.nav.shop}</h2>
      {items.isLoading && <Spinner />}
      {items.data?.length === 0 && <p className="mb-4 text-sm text-sand-500">{s.noItems}</p>}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.data?.map((i) => {
          const out = i.stock === 0;
          return (
            <Card key={i.id} className="flex flex-col">
              <h3 className="font-semibold">{i.name}</h3>
              {i.description && <p className="mt-1 text-sm text-ink-muted">{i.description}</p>}
              <div className="mt-auto flex items-center justify-between pt-3">
                <b className="text-brand-700">{t.coin(i.price)}</b>
                <Button size="sm" disabled={out || balance < i.price} onClick={() => buy(i)}>
                  {out ? s.outOfStock : s.buy}
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="mb-2 font-semibold">{s.myOrders}</h3>
          {orders.data?.length === 0 && <p className="text-sm text-sand-500">{s.noOrders}</p>}
          <ul className="divide-y divide-sand-100 text-sm">
            {orders.data?.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-2 py-2">
                <span>
                  {o.itemName} · {t.coin(o.price)}
                  <span className="block text-xs text-ink-muted">{formatDateTimeTashkent(o.createdAt)}</span>
                </span>
                <Badge tone={TONE[o.status]}>{uz.orderStatus[o.status]}</Badge>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h3 className="mb-2 font-semibold">{t.history}</h3>
          {coins.data?.history.length === 0 && <p className="text-sm text-sand-500">{t.noHistory}</p>}
          <ul className="divide-y divide-sand-100 text-sm">
            {coins.data?.history.map((h) => (
              <li key={h.id} className={cx('flex items-center justify-between gap-2 py-2', h.voidedAt && 'text-sand-400 line-through')}>
                <span>
                  {h.reason}
                  <span className="block text-xs text-ink-muted">{formatDateTimeTashkent(h.createdAt)}</span>
                </span>
                <b className={cx(!h.voidedAt && (h.amount < 0 ? 'text-alert-600' : 'text-brand-700'))}>
                  {h.amount > 0 ? '+' : ''}
                  {h.amount}
                </b>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
