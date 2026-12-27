import { useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { currentMonth, formatDateTimeTashkent, formatSum, uz, type SalaryRow } from '@edex/shared';
import { api } from '../api';
import { c } from '../theme';
import { StatCard } from '../stat';
import { Card, Empty, ErrorBox, Skeleton, MonthStepper, monthName, Screen, Segmented, s } from '../ui';

const t = uz.salary;
type Tab = 'base' | 'BONUS' | 'FINE';

export default function Salary() {
  const [month, setMonth] = useState(currentMonth());
  const [tab, setTab] = useState<Tab>('base');
  const q = useQuery({ queryKey: ['salary', month], queryFn: () => api.get<SalaryRow | null>(`/teacher/salary?month=${month}`) });
  const row = q.data;
  const items = row?.adjustments.filter((a) => a.kind === tab) ?? [];

  return (
    <Screen>
      <Stack.Screen options={{ title: t.title }} />
      <MonthStepper value={month} onChange={setMonth} max={currentMonth()} />
      {q.isLoading && <Skeleton kind="detail" />}
      <ErrorBox error={q.error} />
      {row && (
        <>
          <StatCard
            hero
            icon="wallet"
            label={t.monthTotal(monthName(month))}
            value={formatSum(row.total)}
            share={row.total > 0 ? row.paid / row.total : null}
            hint={uz.stat.paidOut(formatSum(row.paid))}
          >
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {[
                `${t.base} ${formatSum(row.accrued)}`,
                `+${formatSum(row.bonuses)}`,
                `−${formatSum(row.fines)}`,
              ].map((x) => (
                <View key={x} style={{ backgroundColor: '#ffffff26', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
                  <Text style={{ color: c.white, fontFamily: 'Faustina_600SemiBold', fontSize: 13 }}>{x}</Text>
                </View>
              ))}
            </View>
          </StatCard>
          <Text style={s.muted}>{uz.finance.salaryNote}</Text>
          <Segmented
            items={[
              { key: 'base', label: t.payouts },
              { key: 'BONUS', label: t.bonuses },
              { key: 'FINE', label: t.fines },
            ]}
            value={tab}
            onChange={setTab}
          />
          {tab === 'base' ? (
            row.payouts.length === 0 ? (
              <Empty text={t.noItems} />
            ) : (
              row.payouts.map((p) => (
                <Card key={p.id} style={[s.rowBetween, p.voidedAt ? { opacity: 0.5 } : null]}>
                  <Text style={s.muted}>{formatDateTimeTashkent(p.paidAt)}</Text>
                  <Text style={s.name}>{formatSum(p.amount)}</Text>
                </Card>
              ))
            )
          ) : items.length === 0 ? (
            <Empty text={t.noItems} />
          ) : (
            items.map((a) => (
              <Card key={a.id} style={[s.rowBetween, a.voidedAt ? { opacity: 0.5 } : null]}>
                <Text style={[s.name, { flexShrink: 1 }]}>{a.reason}</Text>
                <Text style={{ fontFamily: 'Faustina_700Bold', color: a.kind === 'BONUS' ? c.brand700 : c.alert600 }}>
                  {a.kind === 'BONUS' ? '+' : '−'}
                  {formatSum(a.amount)}
                </Text>
              </Card>
            ))
          )}
        </>
      )}
    </Screen>
  );
}
