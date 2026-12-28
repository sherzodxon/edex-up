import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { canDo, formatPhone, uz, type MyProfile } from '@edex/shared';
import { api, mediaUrl } from '../../api';
import { pickAvatar } from '../../avatar';
import { useAuth } from '../../auth';
import { c } from '../../theme';
import { Avatar, Card, ErrorBox, Skeleton, Screen, s, Title, type IconName } from '../../ui';

const t = uz.profile;

function Item({ icon, color, label, value, onPress }: { icon: IconName; color: string; label: string; value?: string; onPress?: () => void }) {
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={({ pressed }) => [s.rowBetween, { paddingVertical: 10 }, pressed && { opacity: 0.6 }]}>
      <View style={s.row}>
        <View style={{ backgroundColor: color, borderRadius: 12, padding: 8 }}>
          <Ionicons name={icon} size={20} color={c.white} />
        </View>
        <Text style={s.name}>{label}</Text>
      </View>
      <View style={s.row}>
        {value && <Text style={s.muted}>{value}</Text>}
        {onPress && <Ionicons name="chevron-forward" size={18} color={c.sand400} />}
      </View>
    </Pressable>
  );
}

export default function Profile() {
  const qc = useQueryClient();
  const { logout, user: authUser } = useAuth();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.get<MyProfile>('/me') });
  const refresh = () => ['me', 'home'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

  if (me.isLoading) return (
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <Screen><Skeleton kind="detail" /></Screen>
      </SafeAreaView>
    );
  if (!me.data) return <ErrorBox error={me.error} />;
  const { user, avatarPath } = me.data;

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Screen>
        <Title>{t.title}</Title>
        <Card style={s.row} onPress={() => pickAvatar(refresh)}>
          <View>
            <Avatar name={`${user.firstName} ${user.lastName}`} uri={mediaUrl(avatarPath)} size={72} />
            <View style={{ position: 'absolute', right: -4, bottom: -4, backgroundColor: c.brand600, borderRadius: 12, padding: 5 }}>
              <Ionicons name="camera" size={14} color={c.white} />
            </View>
          </View>
          <View style={{ flexShrink: 1 }}>
            <Text style={s.h2} numberOfLines={1}>
              {user.firstName} {user.lastName}
            </Text>
            <Text style={s.muted}>{user.phone ? formatPhone(user.phone) : `@${user.username}`}</Text>
          </View>
        </Card>

        <Text style={[s.muted, { fontFamily: 'Faustina_700Bold', marginTop: 8 }]}>{t.myInfo.toUpperCase()}</Text>
        <Card>
          <Item icon="person" color={c.brand600} label={t.personal} onPress={() => router.push('/personal')} />
          <Item icon="paper-plane" color="#229ED9" label={t.social} onPress={() => router.push('/social')} />
        </Card>

        <Text style={[s.muted, { fontFamily: 'Faustina_700Bold', marginTop: 8 }]}>{t.finance.toUpperCase()}</Text>
        <Card>
          <Item icon="wallet" color={c.brand500} label={uz.salary.title} onPress={() => router.push('/salary')} />
          {canDo(authUser, 'EXAMS') && <Item icon="clipboard" color={c.brand700} label={uz.exam.titles} onPress={() => router.push('/exams')} />}
        </Card>

        <Text style={[s.muted, { fontFamily: 'Faustina_700Bold', marginTop: 8 }]}>{t.settings.toUpperCase()}</Text>
        <Card>
          <Item icon="notifications" color="#f3a521" label={uz.notify.settings} onPress={() => router.push('/notification-settings')} />
          <Item icon="location" color="#2aa5c9" label={t.branch} value={t.branchName} />
          <Item icon="lock-closed" color={c.inkMuted} label={t.password} onPress={() => router.push('/password')} />
          <Item icon="log-out" color={c.alert600} label={uz.common.logout} onPress={logout} />
        </Card>
      </Screen>
    </SafeAreaView>
  );
}
