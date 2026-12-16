import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { FlatList, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatPhone, formatSum, uz, type TeacherStudentRow } from '@edex/shared';
import { api, mediaUrl } from '../../api';
import { c } from '../../theme';
import { Avatar, Badge, Card, Empty, ErrorBox, Loading, s, Title } from '../../ui';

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
          <Card style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Ionicons name="people-outline" size={24} color={c.brand700} />
            <View>
              <Text style={{ fontSize: 22, fontFamily: 'Faustina_800ExtraBold', color: c.ink }}>{list.data?.length ?? '…'}</Text>
              <Text style={[s.muted, { fontSize: 12 }]}>{t.totalStudents}</Text>
            </View>
          </Card>
          <Card style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Ionicons name="alert-circle-outline" size={24} color={c.alert600} />
            <View>
              <Text style={{ fontSize: 22, fontFamily: 'Faustina_800ExtraBold', color: c.alert600 }}>{list.data ? debtors : '…'}</Text>
              <Text style={[s.muted, { fontSize: 12 }]}>{t.debtors}</Text>
            </View>
          </Card>
        </View>
        <View style={[s.input, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
          <Ionicons name="search" size={18} color={c.inkMuted} />
          <TextInput style={{ flex: 1, fontSize: 16, color: c.ink, fontFamily: 'Faustina_400Regular' }} placeholder={uz.common.search} value={q} onChangeText={setQ} />
        </View>
      </View>
      {list.isLoading && <Loading />}
      <ErrorBox error={list.error} />
      <FlatList
        data={rows}
        keyExtractor={(r) => r.student.id}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        ListEmptyComponent={list.data ? <Empty text={uz.common.empty} /> : undefined}
        renderItem={({ item }) => (
          <Card style={s.rowBetween}>
            <View style={[s.row, { flexShrink: 1 }]}>
              <Avatar name={`${item.student.lastName} ${item.student.firstName}`} uri={mediaUrl(item.student.photoPath)} size={44} />
              <View style={{ flexShrink: 1 }}>
                <Text style={s.name} numberOfLines={1}>
                  {item.student.lastName} {item.student.firstName}
                </Text>
                <Text style={s.muted}>{formatPhone(item.student.phone)}</Text>
              </View>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <Badge text={item.groups.map((g) => g.name).join(', ')} />
              <Text style={{ fontFamily: 'Faustina_700Bold', color: item.balance < 0 ? c.alert600 : c.inkMuted }}>
                {item.balance < 0 ? `−${formatSum(-item.balance)}` : formatSum(item.balance)}
              </Text>
            </View>
          </Card>
        )}
      />
    </SafeAreaView>
  );
}
