import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  formatDateTimeTashkent,
  formatSum,
  todayTashkent,
  uz,
  type ExamSummary,
  type MyCoins,
  type MyGroup,
  type MyProfile,
  type StudentFinance,
} from '@edex/shared';
import { api, mediaUrl } from '../../api';
import { c } from '../../theme';
import { TodayTopics } from '../../plan';
import { CheckInCard } from '../../checkin';
import { Avatar, Badge, Card, Empty, ErrorBox, s } from '../../ui';

const t = uz.studentApp;
type ExamRow = ExamSummary & { results: { finalPercent: number | null }[] };

/** Bugungi hafta kuni (1 — dushanba), Tashkent bo'yicha */
const todayWeekday = () => ((new Date(`${todayTashkent()}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;

export default function Home() {
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.get<MyProfile>('/me') });
  const groups = useQuery({ queryKey: ['groups'], queryFn: () => api.get<MyGroup[]>('/student/groups') });
  const coins = useQuery({ queryKey: ['coins'], queryFn: () => api.get<MyCoins>('/student/coins') });
  const finance = useQuery({ queryKey: ['finance'], queryFn: () => api.get<StudentFinance>('/student/finance') });
  const exams = useQuery({ queryKey: ['exams'], queryFn: () => api.get<ExamRow[]>('/student/exams') });
  const refreshing = groups.isRefetching || coins.isRefetching;
  const refresh = () => [me, groups, coins, finance, exams].forEach((q) => q.refetch());

  const wd = todayWeekday();
  const today = (groups.data ?? [])
    .flatMap(({ group: g }) => g.slots.filter((x) => x.weekday === wd).map((x) => ({ g, x })))
    .sort((a, b) => a.x.startTime.localeCompare(b.x.startTime));
  const upcoming = exams.data?.find((e) => e.status === 'SCHEDULED' || e.status === 'ACTIVE');
  const balance = finance.data?.balance ?? 0;
  const user = me.data?.user;

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView style={s.screen} contentContainerStyle={s.screenInner} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
        <View style={s.row}>
          {user && <Avatar name={`${user.firstName} ${user.lastName}`} uri={mediaUrl(me.data?.avatarPath)} size={52} />}
          <View style={{ flexShrink: 1 }}>
            <Text style={s.h2} numberOfLines={1}>
              {user ? t.hello(uz.teacherHome.greeting((new Date().getUTCHours() + 5) % 24), user.firstName) : uz.studentApp.appName}
            </Text>
            <Text style={s.muted}>{uz.appName}</Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Card style={{ flex: 1, backgroundColor: c.brand600, borderColor: c.brand600 }} onPress={() => router.push('/coins')}>
            <Text style={{ color: '#ffffffcc', fontFamily: 'Onest_700Bold', fontSize: 12 }}>{t.coins.toUpperCase()}</Text>
            <Text style={{ color: c.white, fontSize: 28, fontFamily: 'Onest_800ExtraBold' }}>{coins.data?.balance ?? '—'}</Text>
          </Card>
          <Card style={{ flex: 1 }} onPress={() => router.push('/finance')}>
            <Text style={[s.muted, { fontFamily: 'Onest_700Bold', fontSize: 12 }]}>{(balance < 0 ? t.debt : t.balance).toUpperCase()}</Text>
            <Text style={{ fontSize: 20, fontFamily: 'Onest_800ExtraBold', color: balance < 0 ? c.alert600 : c.brand700 }} numberOfLines={1} adjustsFontSizeToFit>
              {finance.data ? formatSum(Math.abs(balance)) : '—'}
            </Text>
          </Card>
        </View>

        <CheckInCard />
        <TodayTopics />

        {upcoming && (
          <Card onPress={() => router.push(`/exam/${upcoming.id}`)} style={[s.rowBetween, { borderColor: c.brand500 }]}>
            <View style={[s.row, { flexShrink: 1 }]}>
              <View style={{ backgroundColor: c.brand50, borderRadius: 12, padding: 8 }}>
                <Ionicons name="clipboard" size={22} color={c.brand700} />
              </View>
              <View style={{ flexShrink: 1 }}>
                <Text style={s.name}>{`${t.upcomingExam} · ${upcoming.group.name}`}</Text>
                <Text style={s.muted}>{upcoming.startsAt ? formatDateTimeTashkent(upcoming.startsAt) : uz.exam.kind[upcoming.kind]}</Text>
              </View>
            </View>
            <Badge text={uz.exam.status[upcoming.status]} tone={upcoming.status === 'ACTIVE' ? 'brand' : 'amber'} />
          </Card>
        )}

        <Text style={[s.muted, { fontFamily: 'Onest_700Bold', marginTop: 4 }]}>{t.todayLessons.toUpperCase()}</Text>
        <ErrorBox error={groups.error} />
        {groups.data && today.length === 0 && <Empty icon="sunny-outline" text={t.noLessonsToday} />}
        {today.map(({ g, x }) => (
          <Card key={x.id} onPress={() => router.push(`/group/${g.id}`)} style={s.row}>
            <View style={{ alignItems: 'center', minWidth: 56 }}>
              <Text style={{ fontSize: 18, fontFamily: 'Onest_800ExtraBold', color: c.brand700 }}>{x.startTime}</Text>
              <Text style={[s.muted, { fontSize: 12 }]}>{x.endTime}</Text>
            </View>
            <View style={{ flexShrink: 1 }}>
              <Text style={s.name}>{g.name}</Text>
              <Text style={s.muted} numberOfLines={1}>
                {[g.course?.name, x.room?.name ?? g.room?.name].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
