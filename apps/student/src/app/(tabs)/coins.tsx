import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatDateTimeTashkent, uz, type MyCoins, type ShopItem, type ShopOrderRow } from '@edex/shared';
import { api } from '../../api';
import { c } from '../../theme';
import { ask, Badge, Btn, Card, Empty, ErrorBox, Screen, Segmented, s, Title } from '../../ui';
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
      <Screen>
        <Title>{uz.nav.myCoins}</Title>
        <View style={{ backgroundColor: c.brand600, borderRadius: 24, padding: 20 }}>
          <Text style={{ color: '#ffffffcc', fontFamily: 'Onest_700Bold', fontSize: 13 }}>{t.balance.toUpperCase()}</Text>
          <Text style={{ color: c.white, fontSize: 40, fontFamily: 'Onest_800ExtraBold' }}>{coins.isLoading ? '—' : balance}</Text>
        </View>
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
                  <Text style={s.name}>{i.name}</Text>
                  {i.description && <Text style={s.muted}>{i.description}</Text>}
                  <View style={[s.rowBetween, { marginTop: 6 }]}>
                    <Text style={{ fontSize: 18, fontFamily: 'Onest_800ExtraBold', color: c.brand700 }}>{t.coin(i.price)}</Text>
                    <View style={{ minWidth: 120 }}>
                      <Btn label={out ? sh.outOfStock : sh.buy} disabled={out || balance < i.price} onPress={() => buy(i)} />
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

        {tab === 'history' && (
          <>
            {coins.data?.history.length === 0 && <Empty icon="time-outline" text={t.noHistory} />}
            {coins.data?.history.map((h) => (
              <Card key={h.id} style={[s.rowBetween, h.voidedAt ? { opacity: 0.5 } : null]}>
                <View style={{ flexShrink: 1 }}>
                  <Text style={[s.name, h.voidedAt ? { textDecorationLine: 'line-through' } : null]}>{h.reason}</Text>
                  <Text style={s.muted}>{formatDateTimeTashkent(h.createdAt)}</Text>
                </View>
                <Text style={{ fontSize: 18, fontFamily: 'Onest_800ExtraBold', color: h.voidedAt ? c.inkMuted : h.amount < 0 ? c.alert600 : c.brand700 }}>
                  {`${h.amount > 0 ? '+' : ''}${h.amount}`}
                </Text>
              </Card>
            ))}
          </>
        )}
      </Screen>
    </SafeAreaView>
  );
}
