import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dayOf, formatDateOnly, todayTashkent, uz, type MyGroup } from '@edex/shared';
import { api } from '../../api';
import { c } from '../../theme';
import { Badge, Card, Empty, ErrorBox, Skeleton, Screen, s, Title } from '../../ui';

/** Guruhlarim: har biri — dars jadvali va kontentga kirish. */
export default function Groups() {
  const q = useQuery({ queryKey: ['groups'], queryFn: () => api.get<MyGroup[]>('/student/groups') });
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Screen>
        <Title>{uz.studentApp.groups}</Title>
        {q.isLoading && <Skeleton />}
        <ErrorBox error={q.error} />
        {q.data?.length === 0 && <Empty icon="people-outline" text={uz.student.noGroups} />}
        {q.data?.map(({ group: g, frozen }) => (
          <Card key={g.id} onPress={() => router.push(`/group/${g.id}`)}>
            <Text style={s.h2}>{g.name}</Text>
            {frozen && <Badge text={uz.memberStatus.FROZEN} tone="amber" />}
            <Text style={s.muted}>
              {g.course?.name ?? uz.lms.noCourse}
              {g.teacher ? ` · ${g.teacher.firstName} ${g.teacher.lastName}` : ''}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              {g.slots.map((x) => (
                <Text key={x.id} style={{ backgroundColor: c.brand50, color: c.brand700, fontFamily: 'Onest_600SemiBold', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden', fontSize: 13 }}>
                  {`${uz.weekdaysShort[x.weekday]} ${x.startTime}`}
                </Text>
              ))}
            </View>
            {g.slots
              .flatMap((x) => x.moves ?? [])
              .filter((m) => dayOf(m.toDate) >= todayTashkent())
              .map((m) => (
                <Text key={m.id} style={[s.muted, { color: c.amber600, marginTop: 4 }]}>
                  {`${uz.lessonMove.moved}: ${formatDateOnly(m.fromDate)} — ${formatDateOnly(m.toDate)} ${m.startTime}–${m.endTime}`}
                </Text>
              ))}
          </Card>
        ))}
      </Screen>
    </SafeAreaView>
  );
}
