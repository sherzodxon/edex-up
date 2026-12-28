import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import type { NotificationData } from '@edex/shared';
import { api, API_URL, getAccessToken } from './api';
import { examLock } from './solver';

// Ilova ochiq bo'lganda ham ko'rsatiladi
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }),
});

let currentToken: string | null = null;

/**
 * Ruxsat so'rab, Expo push tokenini serverga yuboradi.
 * Faqat haqiqiy qurilmada va EAS projectId bo'lsa ishlaydi (development build kerak).
 */
export async function registerPush() {
  try {
    if (Platform.OS === 'web' || !Device.isDevice) return null;
    if (Platform.OS === 'android')
      await Notifications.setNotificationChannelAsync('default', {
        name: 'EdEx Up',
        importance: Notifications.AndroidImportance.HIGH,
        lightColor: '#5B4BE6',
      });
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return null;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) {
      console.warn('[push] EAS projectId yo\'q — `eas init` kerak');
      return null;
    }
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api.post('/me/push-devices', { token, platform: Platform.OS, app: 'student' });
    currentToken = token;
    return token;
  } catch (e) {
    console.warn('[push]', e);
    return null;
  }
}

/** Chiqishdan oldin: bu qurilmaga endi xabar kelmasin. */
export async function unregisterPush() {
  if (!currentToken) return;
  await removeDevice(currentToken).catch(() => undefined);
  currentToken = null;
}

/** Bildirishnomaga bosilganda tegishli ekranga o'tish. */
export function openFromData(data: NotificationData | null | undefined) {
  if (examLock.on) return;
  if (!data) return router.navigate('/notifications');
  if (data.screen === 'chat' && data.id) return router.push(`/chat/${data.id}`);
  if (data.screen === 'group' && data.id) return router.push(`/group/${data.id}${data.tab ? `?tab=${data.tab}` : ''}`);
  if (data.screen === 'coins' || data.screen === 'orders') return router.push('/coins');
  if (data.screen === 'finance') return router.push('/finance');
  if (data.screen === 'foundation' && data.id) return router.push(`/foundation/${data.id}`);
  if (data.screen === 'exam') return router.push(data.id ? `/exam/${data.id}` : '/exams');
  return router.navigate('/notifications');
}

export function listenTaps() {
  const sub = Notifications.addNotificationResponseReceivedListener((r) =>
    openFromData(r.notification.request.content.data as NotificationData),
  );
  return () => sub.remove();
}

const removeDevice = (token: string) =>
  fetch(`${API_URL}/me/push-devices`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAccessToken()}` },
    body: JSON.stringify({ token }),
  });
