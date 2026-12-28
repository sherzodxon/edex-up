import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { formatDateOnly, formatPhone, uz, type MyProfile } from '@edex/shared';
import { api, mediaUrl } from '../api';
import { c } from '../theme';
import { Avatar, Card, ErrorBox, Skeleton, Screen, s } from '../ui';
import { pickAvatar } from '../avatar';

const t = uz.profile;

export default function Personal() {
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.get<MyProfile>('/me') });
  if (me.isLoading) return <Screen><Skeleton kind="detail" /></Screen>;
  if (!me.data) return <ErrorBox error={me.error} />;
  const { user, avatarPath, birthDate } = me.data;
  const rows: [string, string][] = [
    [uz.fields.firstName, user.firstName],
    [uz.fields.lastName, user.lastName],
    user.phone ? [uz.fields.phone, formatPhone(user.phone)] : [uz.fields.username, user.username ?? ''],
    ...(birthDate ? ([[uz.fields.birthDate, formatDateOnly(birthDate)]] as [string, string][]) : []),
  ];
  return (
    <Screen>
      <Stack.Screen options={{ title: t.personal }} />
      <Card style={{ alignItems: 'center', gap: 12, paddingVertical: 24 }}>
        <Avatar name={`${user.firstName} ${user.lastName}`} uri={mediaUrl(avatarPath)} size={110} />
        <Pressable onPress={() => pickAvatar(() => ['me', 'home'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })))}>
          <Text style={{ color: c.brand700, fontFamily: 'Faustina_700Bold', fontSize: 16 }}>{t.changeAvatar}</Text>
        </Pressable>
      </Card>
      <Card>
        {rows.map(([k, v]) => (
          <View key={k} style={[s.rowBetween, { paddingVertical: 8 }]}>
            <Text style={s.muted}>{k}</Text>
            <View style={[s.row, { flexShrink: 1 }]}>
              <Text style={[s.name, { textAlign: 'right' }]}>
                {v}
              </Text>
              <Ionicons name="lock-closed-outline" size={16} color={c.sand400} />
            </View>
          </View>
        ))}
      </Card>
      <Text style={s.muted}>{t.lockedHint}</Text>
    </Screen>
  );
}
