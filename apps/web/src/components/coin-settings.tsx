'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { coinSettingsSchema, uz, type CoinSettings } from '@edex/shared';
import { api } from '@/lib/api';
import { toast } from './feedback';
import { Button, Card, ErrorText, Field, Input, Skeleton, Toggle } from './ui';

const t = uz.coins;
const PATH = '/admin/coins/settings';
/** Yoqilganda taklif qilinadigan kun */
const DEFAULT_DAY = '10';

/** Kunli cheklov: o'chiq — null, yoqiq — oy kuni */
function BlockRow({ label, hint, value, onChange, error }: { label: string; hint: string; value: string | null; onChange: (v: string | null) => void; error?: string }) {
  return (
    <div className="space-y-3 py-4">
      <Toggle label={label} description={hint} checked={value !== null} onChange={(on) => onChange(on ? DEFAULT_DAY : null)} />
      {value !== null && (
        <Field label={t.fromDay} hint={t.fromDayHint} error={error}>
          <Input type="number" min={1} max={31} className="w-28" value={value} onChange={(e) => onChange(e.target.value)} />
        </Field>
      )}
    </div>
  );
}

function Form({ initial }: { initial: CoinSettings }) {
  const qc = useQueryClient();
  const text = (n: number | null) => (n === null ? null : String(n));
  const [coin, setCoin] = useState(text(initial.coinBlockDay));
  const [shop, setShop] = useState(text(initial.shopBlockDay));
  const [teacherCoins, setTeacherCoins] = useState(initial.teacherCoins);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const save = useMutation({
    mutationFn: (d: CoinSettings) => api.put<CoinSettings>(PATH, d),
    onSuccess: (d) => {
      qc.setQueryData([PATH], d);
      toast.success(uz.common.saved);
    },
    onError: toast.error,
  });
  const num = (v: string | null) => (v === null ? null : v === '' ? NaN : Number(v));
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const p = coinSettingsSchema.safeParse({ coinBlockDay: num(coin), shopBlockDay: num(shop), teacherCoins });
        setErrors(p.error?.flatten().fieldErrors ?? {});
        if (p.success) save.mutate(p.data);
      }}
    >
      <div className="divide-y divide-sand-100">
        <BlockRow label={t.coinBlock} hint={t.coinBlockHint} value={coin} onChange={setCoin} error={errors.coinBlockDay?.[0]} />
        <BlockRow label={t.shopBlock} hint={t.shopBlockHint} value={shop} onChange={setShop} error={errors.shopBlockDay?.[0]} />
        <div className="py-4">
          <Toggle label={t.teacherCoins} description={t.teacherCoinsHint} checked={teacherCoins} onChange={setTeacherCoins} />
        </div>
      </div>
      <Button type="submit" disabled={save.isPending}>
        {uz.common.save}
      </Button>
    </form>
  );
}

export function CoinSettingsCard() {
  const q = useQuery({ queryKey: [PATH], queryFn: () => api.get<CoinSettings>(PATH) });
  return (
    <Card className="mt-6 max-w-3xl">
      <h2 className="font-semibold">{t.settings}</h2>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton kind="form" />}
      {q.data && <Form initial={q.data} />}
    </Card>
  );
}
