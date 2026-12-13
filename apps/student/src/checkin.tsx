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
 * Bosh sahifa: bitta tugma — kelmagan bo'lsa «Keldim», kelgan (yoki Face ID'dan o'tgan) bo'lsa «Ketdim».
 * Hudud server'da tekshiriladi. Filial sozlanmagan bo'lsa ko'rinmaydi. Mentor va o'quvchi ilovasida bir xil nusxa.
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
  const last = q.data.last;
  const next: CheckKind = last?.kind === 'IN' ? 'OUT' : 'IN';
  const status = m.isPending
    ? t.locating
    : !last
      ? t.none
      : last.kind === 'OUT'
        ? t.lastOut(hhmm(last.at))
        : (last.via === 'FACE' ? t.lastInFace : t.lastIn)(hhmm(last.at));
  return (
    <Card style={[s.rowBetween, { gap: 12 }]}>
      <View style={[s.row, { gap: 10, flexShrink: 1 }]}>
        <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: c.brand50, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={next === 'OUT' ? 'checkmark-circle' : 'location'} size={22} color={c.brand600} />
        </View>
        <View style={{ flexShrink: 1, gap: 4 }}>
          <Text style={s.name} numberOfLines={2}>
            {status}
          </Text>
          {last?.kind === 'IN' && last.lateMinutes != null && <Badge text={t.late(last.lateMinutes)} tone="amber" />}
        </View>
      </View>
      <Btn
        label={next === 'IN' ? t.in : t.out}
        icon={next === 'IN' ? 'log-in-outline' : 'log-out-outline'}
        variant={next === 'IN' ? 'primary' : 'secondary'}
        onPress={() => m.mutate(next)}
        disabled={m.isPending}
      />
    </Card>
  );
}
