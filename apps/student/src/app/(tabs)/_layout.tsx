import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { uz, type ChatListItem } from '@edex/shared';
import { api } from '../../api';
import { c } from '../../theme';
import type { IconName } from '../../ui';

const icon = (name: IconName) =>
  function TabIcon({ color, focused }: { color: import('react-native').ColorValue; focused: boolean }) {
    return <Ionicons name={(focused ? name : `${name}-outline`) as IconName} size={24} color={color as string} />;
  };

export default function TabsLayout() {
  const chats = useQuery({ queryKey: ['chats'], queryFn: () => api.get<ChatListItem[]>('/chats'), refetchInterval: 10_000 });
  const unread = (chats.data ?? []).reduce((n, x) => n + x.unread, 0);
  // Android 3 tugmali boshqaruv / iPhone indikatori ustida turadi
  const bottom = useSafeAreaInsets().bottom + 12;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.brand600,
        tabBarInactiveTintColor: c.inkMuted,
        // suzib turadigan dumaloq panel (Mentor'da ham shunday)
        tabBarStyle: {
          position: 'absolute',
          left: 10,
          right: 10,
          bottom,
          height: 66,
          paddingTop: 6,
          paddingBottom: 8,
          borderRadius: 26,
          borderTopWidth: 0,
          backgroundColor: c.white,
          shadowColor: c.brand700,
          shadowOpacity: 0.18,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 },
          elevation: 10,
        },
        tabBarItemStyle: { borderRadius: 20, paddingHorizontal: 0 },
        // telefon shrifti kattalashtirilsa ham yozuvlar kesilmasin
        tabBarAllowFontScaling: false,
        tabBarLabelStyle: { fontFamily: 'Onest_600SemiBold', fontSize: 10 },
        sceneStyle: { backgroundColor: c.sand50, paddingBottom: bottom + 66 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: uz.nav.home, tabBarIcon: icon('home') }} />
      <Tabs.Screen name="groups" options={{ title: uz.studentApp.lessons, tabBarIcon: icon('book') }} />
      <Tabs.Screen name="chat" options={{ title: uz.chat.title, tabBarIcon: icon('chatbubble'), tabBarBadge: unread ? unread : undefined }} />
      <Tabs.Screen name="coins" options={{ title: uz.studentApp.coins, tabBarIcon: icon('diamond') }} />
      <Tabs.Screen name="profile" options={{ title: uz.profile.title, tabBarIcon: icon('person') }} />
    </Tabs>
  );
}
