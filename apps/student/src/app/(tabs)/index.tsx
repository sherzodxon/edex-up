import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  formatDateTimeTashkent,
  formatSum,
  showPersonalFoundation,
  lessonsOn,
  todayTashkent,
  uz,
  type ExamSummary,
  type FoundationStudentView,
  type MyCoins,
  type MyGroup,
  type MyProfile,
  type NotificationList,
  type StudentFinance,
  type StudentTodo,
} from '@edex/shared';
import { api, mediaUrl } from '../../api';
import { c } from '../../theme';
import { TodayTopics } from '../../plan';
import { Todo } from '../../scores';
import { StatCard } from '../../stat';
import { CheckInCard } from '../../checkin';
import { FestiveCard, FestiveFall } from '../../festival';
import { Avatar, Badge, Card, Empty, ErrorBox, s } from '../../ui';

const t = uz.studentApp;
type ExamRow = ExamSummary & { results: { finalPercent: number | null }[] };

/** Guruhsiz ochilgan Foundation imtihoni */
function FoundationCard({ v }: { v: FoundationStudentView }) {
  const f = uz.foundation;
  const r = v.current ? null : v.result;
  const can = v.canStart;
  return (
    <Card onPress={() => router.push('/foundation/me')} style={[s.rowBetween, { borderColor: c.brand500 }]}>
      <View style={[s.row, { flexShrink: 1 }]}>
        <View style={{ backgroundColor: c.brand50, borderRadius: 12, padding: 8 }}>
          <Ionicons name="compass" size={22} color={c.brand700} />
        </View>
        <View style={{ flexShrink: 1 }}>
          <Text style={s.name}>{f.title}</Text>
          <Text style={s.muted}>
            {v.current
              ? f.inProgress
              : r
                ? `${f.yourResult}: ${r.total ?? 0}%`
                : can && !can.ok && can.reason === 'notOpen'
                  ? f.opensAt(formatDateTimeTashkent(v.exam!.startsAt))
                  : can && !can.ok
                    ? f.errClosed
                    : f.openUntil(formatDateTimeTashkent(v.exam!.endsAt))}
          </Text>
        </View>
      </View>
      <Ionicons name="chevron-forward" size={20} color={c.inkMuted} />
    </Card>
  );
}

export default function Home() {
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.get<MyProfile>('/me') });
  const groups = useQuery({ queryKey: ['groups'], queryFn: () => api.get<MyGroup[]>('/student/groups') });
  const coins = useQuery({ queryKey: ['coins'], queryFn: () => api.get<MyCoins>('/student/coins') });
  const finance = useQuery({ queryKey: ['finance'], queryFn: () => api.get<StudentFinance>('/student/finance') });
  const exams = useQuery({ queryKey: ['exams'], queryFn: () => api.get<ExamRow[]>('/student/exams') });
  const holidays = useQuery({ queryKey: ['holidays'], queryFn: () => api.get<string[]>('/me/holidays') });
  const todo = useQuery({ queryKey: ['todo'], queryFn: () => api.get<StudentTodo>('/student/todo') });
  const foundation = useQuery({ queryKey: ['lms', 'me', '/foundation'], queryFn: () => api.get<FoundationStudentView>('/student/foundation') });
  const notif = useQuery({ queryKey: ['notifications', 'unread'], queryFn: () => api.get<NotificationList>('/me/notifications'), refetchInterval: 30_000 });
  const unread = notif.data?.unread ?? 0;
  const refreshing = groups.isRefetching || coins.isRefetching;
  const refresh = () => [me, groups, coins, finance, exams, holidays, todo, foundation, notif].forEach((q) => q.refetch());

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
        <View style={s.rowBetween}>
          <View style={[s.row, { flexShrink: 1 }]}>
            {user && <Avatar name={`${user.firstName} ${user.lastName}`} uri={mediaUrl(me.data?.avatarPath)} size={52} />}
            <View style={{ flexShrink: 1 }}>
              <Text style={s.h2} numberOfLines={2}>
                {user ? t.hello(uz.teacherHome.greeting((new Date().getUTCHours() + 5) % 24), user.firstName) : uz.studentApp.appName}
              </Text>
              <Text style={s.muted}>{uz.appName}</Text>
            </View>
          </View>
          <Pressable onPress={() => router.push('/notifications')} accessibilityRole="button" accessibilityLabel={uz.notify.title} style={[s.card, { padding: 10, borderRadius: 16 }]} hitSlop={6}>
            <Ionicons name="notifications-outline" size={22} color={c.ink} />
            {unread > 0 && (
              <View style={{ position: 'absolute', top: -4, right: -4, backgroundColor: c.alert600, borderRadius: 10, paddingHorizontal: 6 }}>
                <Text style={{ color: c.white, fontSize: 11, fontFamily: 'Onest_700Bold' }}>{unread}</Text>
              </View>
            )}
          </Pressable>
        </View>

        <FestiveCard />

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

        {foundation.data && groups.data && showPersonalFoundation(foundation.data, groups.data.length > 0) && <FoundationCard v={foundation.data} />}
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
        {todo.data && <Todo data={todo.data} />}
      </ScrollView>
      <FestiveFall />
    </SafeAreaView>
  );
}
