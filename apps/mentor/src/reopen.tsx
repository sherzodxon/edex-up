import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';
import { MAX_REOPENS, reopenError, uz } from '@edex/shared';
import { ask, toast } from './feedback';
import { c } from './theme';
import { Btn, s } from './ui';

const t = uz.exam;

/** Qoidabuzarlik bilan yopilgan testni qayta ochish: ustoz — faqat birinchisini, keyingisini admin (web). */
export function Reopen({ name, used, leftMs, send, onDone }: { name: string; used: number; leftMs?: number; send: () => Promise<unknown>; onDone: () => void }) {
  if (reopenError(used, 'TEACHER'))
    return (
      <View style={[s.row, { gap: 6 }]}>
        <Ionicons name="lock-closed" size={14} color={c.inkMuted} />
        <Text style={s.muted}>{used >= MAX_REOPENS ? t.reopenLimit(MAX_REOPENS) : t.reopenAdminOnly}</Text>
      </View>
    );
  const go = () =>
    ask(t.grantRetake, leftMs === undefined ? `${name}: ${t.retakeBasis.VIOLATION}` : t.confirmReopen(name, Math.ceil(leftMs / 60_000)), t.grantRetake, async () => {
      try {
        await send();
        toast.success(t.reopened);
        onDone();
      } catch (e) {
        toast.error(e);
      }
    });
  return <Btn label={t.grantRetake} icon="refresh" variant="secondary" onPress={go} />;
}
