import { useQuery } from '@tanstack/react-query';
import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { currentMonth, formatDateTimeTashkent, uz, type ExamSummary } from '@edex/shared';
import { api } from '../api';
import { STATUS_TONE } from '../exam-status';
import { Badge, Card, Empty, ErrorBox, Skeleton, MonthStepper, Screen, s } from '../ui';

const t = uz.exam;

/** Oylik imtihonlar — faqat ko'rish (tuzish va tasdiqlash web panelda). */
export default function Exams() {
  const [month, setMonth] = useState(currentMonth());
  const q = useQuery({ queryKey: ['exams', month], queryFn: () => api.get<ExamSummary[]>(`/teacher/exams?month=${month}`) });
  return (
    <Screen>
      <Stack.Screen options={{ title: t.titles }} />
      <MonthStepper value={month} onChange={setMonth} max={currentMonth()} />
      {q.isLoading && <Skeleton />}
      <ErrorBox error={q.error} />
      {q.data?.length === 0 && <Empty icon="clipboard-outline" text={t.noSlots} />}
      {q.data?.map((e) => (
        <Card key={e.id} onPress={() => router.push(`/exam/${e.id}`)} style={{ gap: 6 }}>
          <View style={s.rowBetween}>
            <Text style={s.name}>{e.group.name}</Text>
            <Badge text={t.status[e.status]} tone={STATUS_TONE[e.status]} />
          </View>
          <Text style={s.muted}>{`${e.title || t.kind[e.kind]} · ${e.startsAt ? formatDateTimeTashkent(e.startsAt) : t.needTimes}`}</Text>
        </Card>
      ))}
    </Screen>
  );
}
