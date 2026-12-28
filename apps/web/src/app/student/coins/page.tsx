'use client';

import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDateTimeTashkent, uz, type CoinTx, type MyCoins, type Paginated, type ShopItem, type ShopOrderRow } from '@edex/shared';
import Link from 'next/link';
import { useState } from 'react';
import { Coins, History, ShoppingBag, Store, TriangleAlert } from 'lucide-react';
import { Pagination, usePaged } from '@/components/pagination';
import { ShopCard } from '@/components/shop-card';
import { StatCard } from '@/components/stat-card';
import { Badge, Card, cx, EmptyState, ErrorText, PageHeader, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { confirmDialog, toast } from '@/components/feedback';

const t = uz.coins;
const s = uz.shop;
const TONE = { PENDING: 'amber', DELIVERED: 'green', CANCELLED: 'slate' } as const;

export default function MyCoinsPage() {
  const qc = useQueryClient();
  const coins = useQuery({ queryKey: ['/student/coins'], queryFn: () => api.get<MyCoins>('/student/coins') });
  const items = useQuery({ queryKey: ['/student/shop/items'], queryFn: () => api.get<ShopItem[]>('/student/shop/items') });
  const orders = useQuery({ queryKey: ['/student/shop/orders'], queryFn: () => api.get<ShopOrderRow[]>('/student/shop/orders') });
  const [page, setPage] = useState(1);
  const history = useQuery({ queryKey: ['/student/coins', 'history', page], queryFn: () => api.get<Paginated<CoinTx>>(`/student/coins/history?page=${page}`), placeholderData: keepPreviousData });
  const { rows: orderRows, pager } = usePaged(orders.data ?? [], '', 20);
  const balance = coins.data?.balance ?? 0;

  async function buy(item: ShopItem) {
    if (!(await confirmDialog({ title: uz.shop.buy, message: s.confirmBuy(item.name, item.price), confirmLabel: uz.shop.buy }))) return;
    try {
      await api.post('/student/shop/orders', { itemId: item.id });
      toast.success(s.bought);
    } catch (e) {
      toast.error(e);
    }
    ['/student/coins', '/student/shop/items', '/student/shop/orders'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  }

  return (
    <>
      <PageHeader title={uz.nav.myCoins} />
      <ErrorText>{coins.error?.message}</ErrorText>
      <StatCard
        hero
        className="mb-4"
        icon={Coins}
        label={t.balance}
        value={<span className="text-4xl">{coins.isLoading ? '…' : balance}</span>}
        hint={items.data && uz.stat.canBuy(items.data.filter((i) => i.stock !== 0 && i.price <= balance).length)}
      />

      {(coins.data?.coinBlocked || coins.data?.shopBlocked) && (
        <Link href="/student/finance" className="mb-4 flex items-start gap-3 rounded-2xl bg-amber-50 p-4 text-sm ring-1 ring-amber-200 transition hover:ring-amber-400">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden />
          <span>
            <b className="block">{t.blockedTitle}</b>
            {[coins.data.coinBlocked && t.blockedCoin, coins.data.shopBlocked && t.blockedShop].filter(Boolean).join(' ')}
          </span>
        </Link>
      )}

      <h2 className="mb-2 font-semibold">{uz.nav.shop}</h2>
      {items.isLoading && <Skeleton kind="cards" />}
      {items.data?.length === 0 && <EmptyState icon={Store} text={s.noItems} />}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {items.data?.map((i) => (
          <ShopCard key={i.id} item={i} balance={balance} blocked={coins.data?.shopBlocked} onBuy={() => buy(i)} />
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="mb-2 font-semibold">{s.myOrders}</h3>
          {orders.data?.length === 0 && <EmptyState bare small icon={ShoppingBag} text={s.noOrders} />}
          <ul className="divide-y divide-sand-100 text-sm">
            {orderRows.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-2 py-2">
                <span>
                  {o.itemName} · {t.coin(o.price)}
                  <span className="block text-xs text-ink-muted">{formatDateTimeTashkent(o.createdAt)}</span>
                </span>
                <Badge tone={TONE[o.status]}>{uz.orderStatus[o.status]}</Badge>
              </li>
            ))}
          </ul>
          <Pagination {...pager} />
        </Card>
        <Card>
          <h3 className="mb-2 font-semibold">{t.history}</h3>
          {history.data?.total === 0 && <EmptyState bare small icon={History} text={t.noHistory} />}
          <ul className="divide-y divide-sand-100 text-sm">
            {history.data?.items.map((h) => (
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
          {history.data && <Pagination page={page} pageSize={history.data.pageSize} total={history.data.total} onPage={setPage} />}
        </Card>
      </div>
    </>
  );
}
