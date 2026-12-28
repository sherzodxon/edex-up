'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Crosshair, ExternalLink, MapPin, Save } from 'lucide-react';
import { useState } from 'react';
import { isDirector, todayTashkent, uz, type AdminCheckIn, type BranchSettingsDto } from '@edex/shared';
import { toast } from '@/components/feedback';
import { Badge, Button, Card, EmptyState, ErrorText, Field, Input, PageHeader, Skeleton } from '@/components/ui';
import { Pagination, usePaged } from '@/components/pagination';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fullName } from '@/lib/options';

const t = uz.checkin;
const hhmm = (iso: string) => new Date(Date.parse(iso) + 5 * 3600_000).toISOString().slice(11, 16);
const num = (v: string) => (v.trim() === '' ? null : Number(v));

/** Filial joylashuvi: «keldim/ketdim» hududi va ustoz kechikish mezoni. */
function BranchForm({ initial }: { initial: BranchSettingsDto }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    latitude: initial.latitude?.toString() ?? '',
    longitude: initial.longitude?.toString() ?? '',
    radiusM: String(initial.radiusM),
    teacherLateMinutes: initial.teacherLateMinutes?.toString() ?? '',
  });
  const save = useMutation({
    mutationFn: () =>
      api.put<BranchSettingsDto>('/admin/branch', {
        latitude: num(f.latitude),
        longitude: num(f.longitude),
        radiusM: Number(f.radiusM),
        teacherLateMinutes: num(f.teacherLateMinutes),
      }),
    onSuccess: (b) => {
      qc.setQueryData(['/admin/branch'], b);
      toast.success(uz.common.saved);
    },
    onError: toast.error,
  });
  const here = () =>
    navigator.geolocation.getCurrentPosition(
      (p) => setF((x) => ({ ...x, latitude: p.coords.latitude.toFixed(6), longitude: p.coords.longitude.toFixed(6) })),
      () => toast.error(t.geoError),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  return (
    <Card className="mb-6">
      <div className="mb-1 flex items-center gap-2">
        <MapPin className="size-5 text-brand-600" aria-hidden />
        <h2 className="font-semibold">{t.settings}</h2>
      </div>
      <p className="mb-4 text-sm text-ink-muted">{t.settingsHint}</p>
      <form
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <Field label={t.latitude}>
          <Input inputMode="decimal" className="font-mono" value={f.latitude} onChange={set('latitude')} placeholder="41.311081" />
        </Field>
        <Field label={t.longitude}>
          <Input inputMode="decimal" className="font-mono" value={f.longitude} onChange={set('longitude')} placeholder="69.240562" />
        </Field>
        <Field label={t.radius}>
          <Input type="number" min={30} max={2000} value={f.radiusM} onChange={set('radiusM')} required />
        </Field>
        <Field label={t.lateMinutes} hint={t.lateHint}>
          <Input type="number" min={1} max={180} value={f.teacherLateMinutes} onChange={set('teacherLateMinutes')} />
        </Field>
        <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
          <Button type="button" variant="secondary" keepLabel onClick={here}>
            <Crosshair className="size-4" aria-hidden />
            {t.useHere}
          </Button>
          {f.latitude && f.longitude && (
            <a
              href={`https://www.google.com/maps?q=${f.latitude},${f.longitude}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-brand-700 hover:underline"
            >
              <ExternalLink className="size-4" aria-hidden />
              {t.map}
            </a>
          )}
          <Button type="submit" keepLabel disabled={save.isPending} className="ml-auto">
            <Save className="size-4" aria-hidden />
            {uz.common.save}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export default function CheckinsPage() {
  const director = isDirector(useAuth().user);
  const [date, setDate] = useState(todayTashkent());
  const branch = useQuery({ queryKey: ['/admin/branch'], queryFn: () => api.get<BranchSettingsDto>('/admin/branch'), enabled: director });
  const log = useQuery({
    queryKey: ['/admin/checkins', date],
    queryFn: () => api.get<AdminCheckIn[]>(`/admin/checkins?date=${date}`),
    enabled: !!date,
    refetchInterval: 30_000,
  });
  const { rows, pager } = usePaged(log.data ?? [], date);

  return (
    <>
      <PageHeader title={uz.nav.checkins} />
      {director && (branch.data ? <BranchForm initial={branch.data} /> : <Skeleton kind="form" />)}

      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-semibold">{t.log}</h2>
        <Input type="date" className="sm:max-w-44" aria-label={t.log} value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      <ErrorText>{log.error?.message}</ErrorText>
      {log.isLoading && <Skeleton />}
      {log.data && !log.data.length && <EmptyState icon={MapPin} text={t.noRows} />}
      {!!log.data?.length && (
        <div className="overflow-x-auto rounded-(--radius-card) bg-white ring-1 ring-sand-200">
          <table className="w-full text-left text-sm sm:min-w-[640px]">
            <thead className="border-b border-sand-200 bg-sand-50 text-xs text-sand-500 uppercase">
              <tr>
                <th className="px-4 py-3 font-medium">{t.time}</th>
                <th className="px-4 py-3 font-medium">{t.who}</th>
                <th className="px-4 py-3 font-medium" />
                <th className="max-sm:hidden px-4 py-3 text-right font-medium">{t.distance}</th>
                <th className="max-sm:hidden px-4 py-3 font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y divide-sand-100">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-mono">{hhmm(r.at)}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{fullName(r.user)}</div>
                    <div className="text-xs text-ink-muted">{t.role[r.user.role]}</div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={r.kind === 'IN' ? 'green' : 'slate'}>{r.kind === 'IN' ? t.in : t.out}</Badge>
                  </td>
                  <td className="max-sm:hidden px-4 py-3 text-right font-mono text-ink-soft">
                    {r.distanceM} m <span className="text-xs text-ink-muted">±{r.accuracyM}</span>
                  </td>
                  <td className="max-sm:hidden px-4 py-3">
                    <span className="flex flex-wrap gap-1">
                      {r.lateMinutes != null && <Badge tone="amber">{t.late(r.lateMinutes)}</Badge>}
                      {r.groups.map((g) => (
                        <Badge key={g} tone="brand">
                          {g}
                        </Badge>
                      ))}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination {...pager} />
    </>
  );
}
