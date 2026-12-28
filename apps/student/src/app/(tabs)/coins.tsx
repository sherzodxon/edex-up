import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatDateTimeTashkent, uz, type CoinTx, type MyCoins, type ShopItem, type ShopOrderRow } from '@edex/shared';
import { api, mediaUrl } from '../../api';
import { Feed, useFeed } from '../../feed';
import { c } from '../../theme';
import { StatCard } from '../../stat';
import { ask, Badge, Btn, Card, Empty, ErrorBox, Segmented, s, Title } from '../../ui';
import { toast } from '../../feedback';

const t = uz.coins;
const sh = uz.shop;
const TONE = { PENDING: 'amber', DELIVERED: 'brand', CANCELLED: 'muted' } as const;
type Tab = 'shop' | 'orders' | 'history';

export default function Coins() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('shop');
  const coins = useQuery({ queryKey: ['coins'], queryFn: () => api.get<MyCoins>('/student/coins') });
  const items = useQuery({ queryKey: ['shop-items'], queryFn: () => api.get<ShopItem[]>('/student/shop/items') });
  const orders = useQuery({ queryKey: ['shop-orders'], queryFn: () => api.get<ShopOrderRow[]>('/student/shop/orders') });
  const history = useFeed<CoinTx>(['coins', 'history'], '/student/coins/history');
  const balance = coins.data?.balance ?? 0;
  const refresh = () => ['coins', 'shop-items', 'shop-orders'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

  const buy = (i: ShopItem) =>
    ask(sh.buy, sh.confirmBuy(i.name, i.price), sh.buy, async () => {
      try {
        await api.post('/student/shop/orders', { itemId: i.id });
        toast.success(sh.bought);
      } catch (e) {
        toast.error(e);
      }
      refresh();
    });

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Feed
        feed={tab === 'history' ? history : undefined}
        empty={<Empty icon="time-outline" text={t.noHistory} />}
        header={
          <>
            <Title>{uz.nav.myCoins}</Title>
            <StatCard
              hero
              size={40}
              icon="star"
              label={t.balance}
              value={coins.isLoading ? '—' : balance}
              hint={items.data && uz.stat.canBuy(items.data.filter((i) => i.stock !== 0 && i.price <= balance).length)}
            />
            {(coins.data?.coinBlocked || coins.data?.shopBlocked) && (
              <Card style={{ backgroundColor: c.amber50 }}>
                <Text style={s.name}>{t.blockedTitle}</Text>
                <Text style={s.muted}>{[coins.data.coinBlocked && t.blockedCoin, coins.data.shopBlocked && t.blockedShop].filter(Boolean).join(' ')}</Text>
              </Card>
            )}
            <Segmented<Tab>
              items={[
                { key: 'shop', label: uz.studentApp.shop, icon: 'storefront' },
                { key: 'orders', label: sh.myOrders, icon: 'bag-handle' },
                { key: 'history', label: t.history, icon: 'time' },
              ]}
              value={tab}
              onChange={setTab}
            />
            <ErrorBox error={coins.error ?? items.error ?? orders.error} />

            {tab === 'shop' && (
              <>
                {items.data?.length === 0 && <Empty icon="storefront-outline" text={sh.noItems} />}
                {items.data?.map((i) => {
                  const out = i.stock === 0;
                  return (
                    <Card key={i.id}>
                      {i.imagePath && <Image source={{ uri: mediaUrl(i.imagePath)! }} resizeMode="contain" style={{ height: 140, borderRadius: 14, backgroundColor: c.sand100 }} />}
                      <Text style={s.name}>{i.name}</Text>
                      {i.description && <Text style={s.muted}>{i.description}</Text>}
                      <View style={[s.rowBetween, { marginTop: 6 }]}>
                        <Text style={{ fontSize: 18, fontFamily: 'Onest_800ExtraBold', color: c.brand700 }}>{t.coin(i.price)}</Text>
                        <View style={{ minWidth: 120 }}>
                          <Btn label={out ? sh.outOfStock : sh.buy} disabled={out || balance < i.price || coins.data?.shopBlocked} onPress={() => buy(i)} />
                        </View>
                      </View>
                    </Card>
                  );
                })}
          </>
        )}

            {tab === 'orders' && (
              <>
                {orders.data?.length === 0 && <Empty icon="bag-handle-outline" text={sh.noOrders} />}
                {orders.data?.map((o) => (
                  <Card key={o.id} style={s.rowBetween}>
                    <View style={{ flexShrink: 1 }}>
                      <Text style={s.name}>{`${o.itemName} · ${t.coin(o.price)}`}</Text>
                      <Text style={s.muted}>{formatDateTimeTashkent(o.createdAt)}</Text>
                    </View>
                    <Badge text={uz.orderStatus[o.status]} tone={TONE[o.status]} />
                  </Card>
                ))}
              </>
            )}
          </>
        }
        renderItem={(h) => (
          <Card style={[s.rowBetween, h.voidedAt ? { opacity: 0.5 } : null]}>
            <View style={{ flexShrink: 1 }}>
              <Text style={[s.name, h.voidedAt ? { textDecorationLine: 'line-through' } : null]}>{h.reason}</Text>
              <Text style={s.muted}>{formatDateTimeTashkent(h.createdAt)}</Text>
            </View>
            <Text style={{ fontSize: 18, fontFamily: 'Onest_800ExtraBold', color: h.voidedAt ? c.inkMuted : h.amount < 0 ? c.alert600 : c.brand700 }}>
              {`${h.amount > 0 ? '+' : ''}${h.amount}`}
            </Text>
          </Card>
        )}
      />
    </SafeAreaView>
  );
}
