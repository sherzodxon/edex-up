import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { FlatList, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatPhone, formatSum, uz, type TeacherStudentRow } from '@edex/shared';
import { api, mediaUrl } from '../../api';
import { c } from '../../theme';
import { StatCard } from '../../stat';
import { Avatar, Card, Empty, ErrorBox, Skeleton, s, Title } from '../../ui';

const t = uz.teacherHome;

export default function Students() {
  const [q, setQ] = useState('');
  const list = useQuery({ queryKey: ['students'], queryFn: () => api.get<TeacherStudentRow[]>('/teacher/students') });
  const rows = (list.data ?? []).filter((r) => `${r.student.firstName} ${r.student.lastName} ${r.student.phone}`.toLowerCase().includes(q.toLowerCase()));
  const debtors = (list.data ?? []).filter((r) => r.balance < 0).length;

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <View style={[s.screenInner, { paddingBottom: 0 }]}>
        <Title>{uz.nav.students}</Title>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <StatCard icon="people" label={t.totalStudents} value={list.data?.length ?? '…'} />
          <StatCard
            icon="alert-circle"
            tone={debtors ? 'alert' : 'brand'}
            label={t.debtors}
            value={list.data ? debtors : '…'}
            share={list.data?.length ? debtors / list.data.length : null}
            hint={list.data?.length ? uz.stat.ofStudents(Math.round((debtors / list.data.length) * 100)) : undefined}
          />
        </View>
        <View style={[s.input, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
          <Ionicons name="search" size={18} color={c.inkMuted} />
          <TextInput style={{ flex: 1, fontSize: 16, color: c.ink, fontFamily: 'Faustina_400Regular' }} placeholder={uz.common.search} placeholderTextColor={c.inkMuted} value={q} onChangeText={setQ} />
        </View>
      </View>
      {list.isLoading && (
        <View style={{ padding: 16 }}>
          <Skeleton />
        </View>
      )}
      <ErrorBox error={list.error} />
      <FlatList
        showsVerticalScrollIndicator={false}
        data={rows}
        keyExtractor={(r) => r.student.id}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        ListEmptyComponent={list.data ? <Empty text={uz.common.empty} /> : undefined}
        renderItem={({ item }) => (
          <Card style={s.rowBetween}>
            <View style={[s.row, { flexShrink: 1 }]}>
              <Avatar name={`${item.student.firstName} ${item.student.lastName}`} uri={mediaUrl(item.student.photoPath)} size={44} />
              <View style={{ flexShrink: 1 }}>
                <Text style={s.name} numberOfLines={2}>
                  {item.student.firstName} {item.student.lastName}
                </Text>
                <Text style={s.muted} numberOfLines={1}>
                  {formatPhone(item.student.phone)}
                </Text>
                <Text style={[s.muted, { color: c.brand700 }]} numberOfLines={1}>
                  {item.groups.map((g) => g.name).join(', ')}
                </Text>
              </View>
            </View>
            <Text numberOfLines={1} style={{ flexShrink: 0, fontFamily: 'Faustina_700Bold', color: item.balance < 0 ? c.alert600 : c.inkMuted }}>
              {item.balance < 0 ? `−${formatSum(-item.balance)}` : formatSum(item.balance)}
            </Text>
          </Card>
        )}
      />
    </SafeAreaView>
  );
}
