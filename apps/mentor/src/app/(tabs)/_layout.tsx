import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Tabs } from 'expo-router';
import { canDo, uz, type ChatListItem } from '@edex/shared';
import { api } from '../../api';
import { useAuth } from '../../auth';
import { c } from '../../theme';
import type { IconName } from '../../ui';

const icon = (name: IconName) =>
  function TabIcon({ color, focused }: { color: import("react-native").ColorValue; focused: boolean }) {
    return <Ionicons name={(focused ? name : `${name}-outline`) as IconName} size={24} color={color as string} />;
  };

export default function TabsLayout() {
  const { user } = useAuth();
  const chats = useQuery({ queryKey: ['chats'], queryFn: () => api.get<ChatListItem[]>('/chats'), refetchInterval: 10_000 });
  const unread = (chats.data ?? []).reduce((n, x) => n + x.unread, 0);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.brand600,
        tabBarInactiveTintColor: c.inkMuted,
        tabBarStyle: { backgroundColor: c.white, borderTopColor: c.sand200 },
        sceneStyle: { backgroundColor: c.sand50 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: uz.nav.dashboard, tabBarIcon: icon('home') }} />
      <Tabs.Screen name="students" options={{ title: uz.teacherHome.students, tabBarIcon: icon('school') }} />
      <Tabs.Screen
        name="chat"
        options={{ title: uz.chat.title, tabBarIcon: icon('chatbubble'), tabBarBadge: unread ? unread : undefined }}
      />
      {/* yordamchi ustozda uy vazifasi ruxsati bo'lmasa — yashirin */}
      <Tabs.Screen name="results" options={{ title: uz.teacherHome.resultsTab, tabBarIcon: icon('clipboard'), href: canDo(user, 'HOMEWORK') ? undefined : null }} />
      <Tabs.Screen name="profile" options={{ title: uz.profile.title, tabBarIcon: icon('person') }} />
    </Tabs>
  );
}
