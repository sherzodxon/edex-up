import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { Text, View } from 'react-native';
import { uz, type CheckInRow, type CheckKind, type MyCheckIns } from '@edex/shared';
import { api } from './api';
import { toast } from './feedback';
import { c } from './theme';
import { Badge, Btn, Card, s } from './ui';

const t = uz.checkin;
const hhmm = (iso: string) => new Date(Date.parse(iso) + 5 * 3600_000).toISOString().slice(11, 16);

async function position() {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (!perm.granted) throw new Error(t.permission);
  try {
    return await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  } catch {
    throw new Error(t.noGps);
  }
}

/**
 * Bosh sahifa: «Keldim / Ketdim». Hudud server'da tekshiriladi (keldim — ichida, ketdim — tashqarida), vaqt — server vaqti.
 * Filial sozlanmagan bo'lsa ko'rinmaydi. Mentor va o'quvchi ilovasida bir xil nusxa (o'zgartirsangiz ikkalasini).
 */
export function CheckInCard() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['checkin'], queryFn: () => api.get<MyCheckIns>('/checkin') });
  const m = useMutation({
    mutationFn: async (kind: CheckKind) => {
      const pos = await position();
      return api.post<CheckInRow>('/checkin', {
        kind,
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy ?? 9999,
        mocked: pos.mocked === true,
      });
    },
    onSuccess: (r) => {
      toast.success(r.kind === 'OUT' ? t.doneOut : r.groups.length ? t.doneInGroups(r.groups.join(', ')) : t.doneIn);
      void qc.invalidateQueries({ queryKey: ['checkin'] });
    },
    onError: (e) => toast.error(e),
  });

  if (!q.data?.enabled) return null;
  const last = q.data.today.at(-1);
  return (
    <Card style={{ gap: 10 }}>
      <View style={s.rowBetween}>
        <View style={[s.row, { gap: 8, flexShrink: 1 }]}>
          <Ionicons name="location-outline" size={20} color={c.brand600} />
          <Text style={s.name}>{t.title}</Text>
        </View>
        {last?.lateMinutes != null && <Badge text={t.late(last.lateMinutes)} tone="amber" />}
      </View>
      <Text style={s.muted}>{m.isPending ? t.locating : last ? (last.kind === 'IN' ? t.lastIn : t.lastOut)(hhmm(last.at)) : t.none}</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Btn label={t.in} icon="log-in-outline" onPress={() => m.mutate('IN')} disabled={m.isPending} />
        </View>
        <View style={{ flex: 1 }}>
          <Btn label={t.out} icon="log-out-outline" variant="secondary" onPress={() => m.mutate('OUT')} disabled={m.isPending} />
        </View>
      </View>
      <Text style={[s.muted, { fontSize: 12 }]}>{t.hint(q.data.radiusM)}</Text>
    </Card>
  );
}
