import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { todayTashkent, uz, type GroupRow, type HomeworkDay } from '@edex/shared';
import { api } from '../../api';
import { shareTone, StatCard } from '../../stat';
import { Avatar, Badge, Card, DateStepper, Empty, ErrorBox, Skeleton, Screen, Segmented, s, Title } from '../../ui';

const t = uz.homework;
const PASS = 60;

/** Mashq natijalari: guruh va kun bo'yicha uy vazifasi foizlari. */
export default function Results() {
  const groups = useQuery({ queryKey: ['groups'], queryFn: () => api.get<GroupRow[]>('/teacher/groups') });
  const active = (groups.data ?? []).filter((g) => g.status === 'ACTIVE');
  const [groupId, setGroupId] = useState<string>();
  const [date, setDate] = useState(todayTashkent());
  useEffect(() => {
    if (!groupId && active[0]) setGroupId(active[0].id);
  }, [active, groupId]);
  const day = useQuery({
    queryKey: ['homework', groupId, date],
    queryFn: () => api.get<HomeworkDay>(`/groups/${groupId}/homework?date=${date}`),
    enabled: !!groupId,
  });

  // Kun bo'yicha har bir o'quvchining o'rtacha foizi
  const perStudent = (day.data?.students ?? []).map((st) => {
    const vals = (day.data?.homeworks ?? []).map((h) => h.results[st.id]).filter((v): v is number => v !== undefined);
    return { st, pct: vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null };
  });
  const scored = perStudent.filter((x) => x.pct !== null);
  const passed = scored.filter((x) => x.pct! >= PASS).length;
  const avg = scored.length ? Math.round(scored.reduce((a, x) => a + x.pct!, 0) / scored.length) : 0;

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Screen>
        <Title>{t.results}</Title>
        {groups.isLoading && <Skeleton />}
        {active.length > 0 && (
          <Segmented items={active.map((g) => ({ key: g.id, label: g.name }))} value={groupId ?? ''} onChange={setGroupId} />
        )}
        <DateStepper value={date} onChange={setDate} max={todayTashkent()} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <StatCard icon="people" label={t.students} value={day.data?.students.length ?? 0} />
          <StatCard icon="stats-chart" label={t.avg} value={scored.length ? `${avg}%` : '—'} tone={scored.length ? shareTone(avg / 100) : 'brand'} share={scored.length ? avg / 100 : null} />
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <StatCard icon="checkmark-circle" label={t.passed} value={passed} share={scored.length ? passed / scored.length : null} />
          <StatCard icon="close-circle" label={t.failed} value={scored.length - passed} tone="alert" share={scored.length ? (scored.length - passed) / scored.length : null} />
        </View>
        <Text style={[s.muted, { fontSize: 12 }]}>{t.passHint}</Text>
        <ErrorBox error={day.error} />
        {day.data && day.data.homeworks.length === 0 && <Empty icon="document-text-outline" text={t.empty} />}
        {day.data &&
          day.data.homeworks.length > 0 &&
          perStudent.map(({ st, pct }) => (
            <Card key={st.id} style={s.rowBetween}>
              <View style={[s.row, { flexShrink: 1 }]}>
                <Avatar name={`${st.firstName} ${st.lastName}`} size={40} />
                <Text style={s.name}>
                  {st.firstName} {st.lastName}
                </Text>
              </View>
              <Badge text={pct === null ? '—' : `${pct}%`} tone={pct === null ? 'muted' : pct >= PASS ? 'brand' : 'alert'} />
            </Card>
          ))}
      </Screen>
    </SafeAreaView>
  );
}
