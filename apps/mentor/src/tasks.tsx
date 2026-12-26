import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pressable, Text, View } from 'react-native';
import { formatDateOnly, todayTashkent, uz, type StaffTaskRow } from '@edex/shared';
import { api } from './api';
import { toast } from './feedback';
import { c } from './theme';
import { Badge, Card, s } from './ui';

const t = uz.staffTasks;

function TaskLine({ task }: { task: StaffTaskRow }) {
  const qc = useQueryClient();
  const today = todayTashkent();
  const done = !!task.doneAt;
  const mark = useMutation({
    mutationFn: () => api.put(`/tasks/${task.id}/done`, { done: !done }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks'] }),
    onError: (e) => toast.error(e),
  });
  return (
    <Pressable
      onPress={() => mark.mutate()}
      disabled={mark.isPending}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done, disabled: mark.isPending }}
      accessibilityLabel={task.title}
      style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.sand200, opacity: mark.isPending ? 0.5 : 1 }}
    >
      <Ionicons name={done ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={done ? c.brand600 : c.sand400} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={{ fontFamily: 'Faustina_600SemiBold', fontSize: 15, color: done ? c.inkMuted : c.ink, textDecorationLine: done ? 'line-through' : 'none' }}>{task.title}</Text>
        {!!task.note && <Text style={s.muted}>{task.note}</Text>}
        {!done && (
          <View style={{ flexDirection: 'row' }}>
            <Badge
              text={task.dueDate === today ? t.today : task.dueDate < today ? `${t.overdue}: ${formatDateOnly(task.dueDate)}` : formatDateOnly(task.dueDate)}
              tone={task.dueDate < today ? 'alert' : task.dueDate === today ? 'amber' : 'muted'}
            />
          </View>
        )}
      </View>
    </Pressable>
  );
}

/** Bosh sahifa: admin bergan vazifalar (bo'lmasa ko'rinmaydi). Qator bosilsa — bajarildi. */
export function MyTasks() {
  const q = useQuery({ queryKey: ['tasks'], queryFn: () => api.get<StaffTaskRow[]>('/tasks'), refetchInterval: 60_000 });
  const tasks = q.data ?? [];
  if (!tasks.length) return null;
  const open = tasks.filter((x) => !x.doneAt).length;
  return (
    <Card>
      <View style={[s.row, { marginBottom: 4 }]}>
        <Ionicons name="checkbox-outline" size={20} color={c.brand600} />
        <Text style={s.name}>{t.mine}</Text>
        {open > 0 && <Badge text={String(open)} />}
      </View>
      {tasks.map((x) => (
        <TaskLine key={x.id} task={x} />
      ))}
    </Card>
  );
}
