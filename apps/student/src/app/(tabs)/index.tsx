import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  formatDateTimeTashkent,
  formatSum,
  lessonsOn,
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
import { StatCard } from '../../stat';
import { CheckInCard } from '../../checkin';
import { Avatar, Badge, Card, Empty, ErrorBox, s } from '../../ui';

const t = uz.studentApp;
type ExamRow = ExamSummary & { results: { finalPercent: number | null }[] };

export default function Home() {
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.get<MyProfile>('/me') });
  const groups = useQuery({ queryKey: ['groups'], queryFn: () => api.get<MyGroup[]>('/student/groups') });
  const coins = useQuery({ queryKey: ['coins'], queryFn: () => api.get<MyCoins>('/student/coins') });
  const finance = useQuery({ queryKey: ['finance'], queryFn: () => api.get<StudentFinance>('/student/finance') });
  const exams = useQuery({ queryKey: ['exams'], queryFn: () => api.get<ExamRow[]>('/student/exams') });
  const holidays = useQuery({ queryKey: ['holidays'], queryFn: () => api.get<string[]>('/me/holidays') });
  const refreshing = groups.isRefetching || coins.isRefetching;
  const refresh = () => [me, groups, coins, finance, exams, holidays].forEach((q) => q.refetch());

  const day = todayTashkent();
  const today = (holidays.data?.includes(day) ? [] : (groups.data ?? []))
    .flatMap(({ group: g }) => lessonsOn(g.slots, day).map((x) => ({ g, x })))
    .sort((a, b) => a.x.startTime.localeCompare(b.x.startTime));
  const upcoming = exams.data?.find((e) => e.status === 'SCHEDULED' || e.status === 'ACTIVE');
  const balance = finance.data?.balance ?? 0;
  const user = me.data?.user;

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={false} style={s.screen} contentContainerStyle={s.screenInner} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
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
          <StatCard hero size={28} icon="star" label={t.coins} value={coins.data?.balance ?? '—'} onPress={() => router.push('/coins')} />
          <StatCard
            size={20}
            icon="wallet"
            tone={balance < 0 ? 'alert' : 'brand'}
            label={balance < 0 ? t.debt : t.balance}
            value={finance.data ? formatSum(Math.abs(balance)) : '—'}
            share={finance.data?.charged ? finance.data.paid / finance.data.charged : null}
            hint={finance.data && (balance < 0 ? uz.stat.debt : uz.stat.noDebt)}
            onPress={() => router.push('/finance')}
          />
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
        {groups.data && !holidays.isLoading && today.length === 0 && <Empty icon="sunny-outline" text={t.noLessonsToday} />}
        {!holidays.isLoading && today.map(({ g, x }) => (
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
