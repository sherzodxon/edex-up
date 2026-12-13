import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatSum, uz, type NotificationList, type TeacherHome } from '@edex/shared';
import { api, mediaUrl } from '../../api';
import { c } from '../../theme';
import { TodayTopics } from '../../plan';
import { PendingLessons } from '../../pending';
import { CheckInCard } from '../../checkin';
import { Avatar, Card, Empty, ErrorBox, Loading, s, Segmented, monthName } from '../../ui';

const t = uz.teacherHome;
const tashkentHour = () => (new Date().getUTCHours() + 5) % 24;
const weekday = () => ((new Date(Date.now() + 5 * 3600_000).getUTCDay() + 6) % 7) + 1;

export default function Home() {
  const q = useQuery({ queryKey: ['home'], queryFn: () => api.get<TeacherHome>('/teacher/home'), refetchInterval: 60_000 });
  const notif = useQuery({ queryKey: ['notifications'], queryFn: () => api.get<NotificationList>('/me/notifications'), refetchInterval: 30_000 });
  const unreadNotif = notif.data?.unread ?? 0;
  const [hidden, setHidden] = useState(true);
  const [filter, setFilter] = useState<'all' | 'today'>('all');

  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorBox error={q.error} />;
  const d = q.data;
  const groups = filter === 'today' ? d.groups.filter((g) => g.isToday) : d.groups;

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={s.screenInner} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}>
        <View style={s.rowBetween}>
          <View style={{ flexShrink: 1 }}>
            <Text style={s.muted}>{t.greeting(tashkentHour())},</Text>
            <Text style={s.h2} numberOfLines={1}>
              {d.user.firstName} {d.user.lastName}
            </Text>
          </View>
          <View style={s.row}>
            <Pressable onPress={() => router.push('/notifications')} style={[s.card, { padding: 10, borderRadius: 16 }]} hitSlop={6}>
              <Ionicons name="notifications-outline" size={22} color={c.ink} />
              {unreadNotif > 0 && (
                <View style={{ position: 'absolute', top: -4, right: -4, backgroundColor: c.alert600, borderRadius: 10, paddingHorizontal: 6 }}>
                  <Text style={{ color: c.white, fontSize: 11, fontFamily: 'Faustina_700Bold' }}>{unreadNotif}</Text>
                </View>
              )}
            </Pressable>
            <Pressable onPress={() => router.push('/profile')}>
              <Avatar name={`${d.user.firstName} ${d.user.lastName}`} uri={mediaUrl(d.avatarPath)} size={52} />
            </Pressable>
          </View>
        </View>

        <View style={[s.row, { alignSelf: 'flex-start', backgroundColor: c.white, borderRadius: 999, borderWidth: 1, borderColor: c.sand200, paddingHorizontal: 14, paddingVertical: 8 }]}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: d.todayLessons ? c.brand500 : c.sand400 }} />
          <Text style={{ fontFamily: 'Faustina_600SemiBold', color: c.ink }}>{t.todayLessons(d.todayLessons)}</Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Card style={{ flex: 1 }}>
            <View style={s.row}>
              <View style={{ backgroundColor: c.amber50, borderRadius: 12, padding: 8 }}>
                <Ionicons name="trophy-outline" size={20} color={c.amber600} />
              </View>
              <Text style={s.muted}>{t.rating}</Text>
            </View>
            <Text style={{ fontSize: 30, fontFamily: 'Faustina_800ExtraBold', color: c.ink }}>{d.rating.score ?? '—'}</Text>
            <Text style={[s.muted, { fontSize: 12 }]}>
              {d.rating.rank ? t.ratingRank(d.rating.rank, d.rating.total) : t.ratingNone}
            </Text>
          </Card>
          <Card style={{ flex: 1 }} onPress={() => router.push('/salary')}>
            <View style={s.rowBetween}>
              <View style={s.row}>
                <View style={{ backgroundColor: c.brand50, borderRadius: 12, padding: 8 }}>
                  <Ionicons name="wallet-outline" size={20} color={c.brand700} />
                </View>
                <Text style={s.muted}>{t.salary}</Text>
              </View>
              <Pressable hitSlop={10} onPress={() => setHidden(!hidden)} accessibilityLabel={t.salary}>
                <Ionicons name={hidden ? 'eye-off-outline' : 'eye-outline'} size={20} color={c.inkMuted} />
              </Pressable>
            </View>
            <Text style={{ fontSize: 22, fontFamily: 'Faustina_800ExtraBold', color: c.ink }} numberOfLines={1} adjustsFontSizeToFit>
              {hidden ? '••••••' : formatSum(d.salary.total)}
            </Text>
            <Text style={[s.muted, { fontSize: 12 }]}>{monthName(d.salary.month)}</Text>
          </Card>
        </View>

        <CheckInCard />
        <PendingLessons />
        <TodayTopics />

        <View style={s.rowBetween}>
          <Text style={s.h2}>
            {t.groups} <Text style={s.muted}>{d.groups.length}</Text>
          </Text>
          <Segmented
            items={[
              { key: 'all', label: t.all },
              { key: 'today', label: t.today },
            ]}
            value={filter}
            onChange={setFilter}
          />
        </View>
        {groups.length === 0 && <Empty icon="calendar-outline" text={filter === 'today' ? t.noToday : uz.teacher.noGroups} />}
        {groups.map((g) => {
          const slot = g.slots.find((x) => x.weekday === weekday()) ?? g.slots[0];
          return (
            <Card key={g.id} onPress={() => router.push(`/group/${g.id}`)}>
              <View style={s.rowBetween}>
                <View style={[s.row, { flexShrink: 1 }]}>
                  <Avatar name={g.name} size={48} />
                  <View style={{ flexShrink: 1, gap: 4 }}>
                    <Text style={s.name} numberOfLines={1}>
                      {g.name}
                    </Text>
                    {g.room && (
                      <View style={[s.row, { gap: 4 }]}>
                        <Ionicons name="business-outline" size={14} color={c.inkMuted} />
                        <Text style={s.muted}>{g.room.name}</Text>
                      </View>
                    )}
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={s.muted}>{g.course?.name}</Text>
                  {slot && (
                    <Text style={{ fontFamily: 'Faustina_700Bold', color: c.ink }}>
                      {slot.startTime} – {slot.endTime}
                    </Text>
                  )}
                </View>
              </View>
            </Card>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
