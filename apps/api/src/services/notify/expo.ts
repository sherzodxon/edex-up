/** Expo Push API (Android FCM va iOS APNs bitta yo'l bilan). https://docs.expo.dev/push-notifications/sending-notifications/ */
const URL = 'https://exp.host/--/api/v2/push/send';
const CHUNK = 100;

export type PushMessage = { to: string; title: string; body: string; data?: unknown; sound?: 'default'; channelId?: string };
type Ticket = { status: 'ok' | 'error'; details?: { error?: string } };

export const chunk = <T>(xs: T[], n = CHUNK) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

/** Qaysi tokenlar endi yaroqsiz (ilova o'chirilgan) — bazadan o'chiriladi. */
export function invalidTokens(messages: PushMessage[], tickets: Ticket[]) {
  return messages.filter((_, i) => tickets[i]?.status === 'error' && tickets[i].details?.error === 'DeviceNotRegistered').map((m) => m.to);
}

export const isExpoToken = (t: string) => /^Expo(nent)?PushToken\[.+\]$/.test(t);

export async function sendExpoPush(messages: PushMessage[]): Promise<string[]> {
  const bad: string[] = [];
  for (const batch of chunk(messages)) {
    const res = await fetch(URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(process.env.EXPO_ACCESS_TOKEN && { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` }),
      },
      body: JSON.stringify(batch),
    });
    if (!res.ok) throw new Error(`Expo push ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const { data } = (await res.json()) as { data: Ticket[] };
    bad.push(...invalidTokens(batch, data));
  }
  return bad;
}
