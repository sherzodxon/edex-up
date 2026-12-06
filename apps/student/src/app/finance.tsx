import { useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { Text, View } from 'react-native';
import { formatDateOnly, formatDateTimeTashkent, formatMonth, formatSum, uz, type StudentFinance } from '@edex/shared';
import { api } from '../api';
import { c } from '../theme';
import { Card, Empty, ErrorBox, Loading, Screen, s } from '../ui';

const t = uz.finance;

function Row({ left, sub, right, voided, tone }: { left: string; sub?: string; right: string; voided?: boolean; tone?: string }) {
  return (
    <View style={[s.rowBetween, { paddingVertical: 8 }, voided ? { opacity: 0.45 } : null]}>
      <View style={{ flexShrink: 1 }}>
        <Text style={[s.name, { fontSize: 15 }, voided ? { textDecorationLine: 'line-through' } : null]}>{left}</Text>
        {sub && <Text style={[s.muted, { fontSize: 12 }]}>{sub}</Text>}
      </View>
      <Text style={{ fontFamily: 'Onest_800ExtraBold', fontSize: 15, color: tone ?? c.ink }}>{right}</Text>
    </View>
  );
}

/** To'lovlarim: balans, to'lovlar, hisob-kitob va sababli kunlar (faqat ko'rish). */
export default function Finance() {
  const q = useQuery({ queryKey: ['finance'], queryFn: () => api.get<StudentFinance>('/student/finance') });
  const d = q.data;
  return (
    <Screen>
      <Stack.Screen options={{ title: uz.nav.myFinance }} />
      {q.isLoading && <Loading />}
      <ErrorBox error={q.error} />
      {d && (
        <>
          <View style={{ backgroundColor: d.balance < 0 ? c.alert600 : c.brand600, borderRadius: 24, padding: 20, gap: 6 }}>
            <Text style={{ color: '#ffffffcc', fontFamily: 'Onest_700Bold', fontSize: 13 }}>{t.balance.toUpperCase()}</Text>
            <Text style={{ color: c.white, fontSize: 30, fontFamily: 'Onest_800ExtraBold' }}>{formatSum(d.balance)}</Text>
            <Text style={{ color: '#ffffffdd', fontFamily: 'Onest_600SemiBold' }}>{`${t.charged}: ${formatSum(d.charged)} · ${t.paid}: ${formatSum(d.paid)}`}</Text>
          </View>

          <Text style={[s.muted, { fontFamily: 'Onest_700Bold', marginTop: 4 }]}>{t.paymentsList.toUpperCase()}</Text>
          <Card>
            {d.payments.length === 0 && <Empty icon="cash-outline" text={uz.common.empty} />}
            {d.payments.map((p) => (
              <Row key={p.id} left={p.groupName} sub={`${formatDateTimeTashkent(p.paidAt)} · ${uz.paymentMethod[p.method]}`} right={formatSum(p.amount)} voided={!!p.voidedAt} tone={c.brand700} />
            ))}
          </Card>

          <Text style={[s.muted, { fontFamily: 'Onest_700Bold', marginTop: 4 }]}>{t.chargesList.toUpperCase()}</Text>
          <Card>
            {d.charges.length === 0 && <Empty icon="receipt-outline" text={uz.common.empty} />}
            {d.charges.map((x) => (
              <Row
                key={x.id}
                left={`${formatMonth(x.month)} · ${x.groupName}`}
                sub={[x.discountPercent > 0 ? `−${x.discountPercent}%` : null, x.note].filter(Boolean).join(' · ') || undefined}
                right={formatSum(x.amount)}
                voided={!!x.voidedAt}
                tone={x.amount < 0 ? c.brand700 : undefined}
              />
            ))}
          </Card>

          {d.excused.length > 0 && (
            <>
              <Text style={[s.muted, { fontFamily: 'Onest_700Bold', marginTop: 4 }]}>{t.excused.toUpperCase()}</Text>
              <Card>
                {d.excused.map((e) => (
                  <Row
                    key={e.id}
                    left={formatDateOnly(e.date)}
                    sub={[e.group?.name, e.reason].filter(Boolean).join(' · ')}
                    right={e.creditCharge && !e.creditCharge.voidedAt ? formatSum(e.creditCharge.amount) : ''}
                    voided={!!e.voidedAt}
                    tone={c.brand700}
                  />
                ))}
              </Card>
            </>
          )}
        </>
      )}
    </Screen>
  );
}
