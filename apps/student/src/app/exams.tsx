import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { Text, View } from 'react-native';
import { formatDateTimeTashkent, uz, type ExamSummary } from '@edex/shared';
import { api } from '../api';
import { TONE } from '../exam-tone';
import { Badge, Card, Empty, ErrorBox, Skeleton, Screen, s } from '../ui';

const t = uz.exam;
type Row = ExamSummary & { results: { finalPercent: number | null }[] };

export default function Exams() {
  const q = useQuery({ queryKey: ['exams'], queryFn: () => api.get<Row[]>('/student/exams') });
  return (
    <Screen>
      <Stack.Screen options={{ title: t.titles }} />
      {q.isLoading && <Skeleton />}
      <ErrorBox error={q.error} />
      {q.data?.length === 0 && <Empty icon="clipboard-outline" text={uz.common.empty} />}
      {q.data?.map((e) => (
        <Card key={e.id} onPress={() => router.push(`/exam/${e.id}`)} style={{ gap: 6 }}>
          <View style={s.rowBetween}>
            <Text style={s.name}>{e.title || `${t.title} · ${e.group.name}`}</Text>
            <Badge text={t.status[e.status]} tone={TONE[e.status]} />
          </View>
          <View style={s.rowBetween}>
            <Text style={s.muted}>{e.startsAt ? formatDateTimeTashkent(e.startsAt) : t.kind[e.kind]}</Text>
            {e.status === 'FINISHED' && e.results[0]?.finalPercent != null && <Text style={[s.name, { flexShrink: 0 }]}>{`${e.results[0].finalPercent}%`}</Text>}
          </View>
        </Card>
      ))}
    </Screen>
  );
}
