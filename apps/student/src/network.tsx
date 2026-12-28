import { Ionicons } from '@expo/vector-icons';
import { onlineManager, QueryClient } from '@tanstack/react-query';
import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';
import { useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { uz } from '@edex/shared';
import { c } from './theme';
import { s } from './ui';

/** Internet holati (ikkala ilovada bir xil nusxa). Aloqa qaytganda ekrandagi so'rovlar o'zi yangilanadi. */
onlineManager.setEventListener((setOnline) => {
  const apply = (n: NetworkState) => setOnline(n.isConnected !== false && n.isInternetReachable !== false);
  getNetworkStateAsync().then(apply).catch(() => undefined);
  const sub = addNetworkStateListener(apply);
  return () => sub.remove();
});

/**
 * `networkMode: 'always'` — aloqa yo'q deb topilsa ham so'rov yuboriladi va xatosi darhol ko'rinadi. Standart rejimda so'rov
 * jim kutib turardi: ekran bo'sh qolar, bosilgan amal esa aloqa qaytganda foydalanuvchi bilmagan holda bajarilib ketardi.
 */
export const createQueryClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: 1, networkMode: 'always', refetchOnReconnect: true }, mutations: { networkMode: 'always' } } });

export const useOnline = () => useSyncExternalStore(onlineManager.subscribe, () => onlineManager.isOnline(), () => true);

/** Ekran pastidagi chiziq: hech narsani yopmaydi, kontent uning ustida qoladi. */
export function OfflineBar() {
  const { bottom } = useSafeAreaInsets();
  if (useOnline()) return null;
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 + bottom, backgroundColor: c.ink }}>
      <Ionicons name="cloud-offline-outline" size={16} color={c.white} />
      <Text style={[s.muted, { flexShrink: 1, color: c.white, fontSize: 13 }]}>{uz.common.offlineHint}</Text>
    </View>
  );
}
