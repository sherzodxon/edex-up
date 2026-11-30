'use client';

import { useRef, useState } from 'react';
import { uz } from '@edex/shared';
import { uploadFile } from '@/lib/api';
import { Button } from '../ui';

/** Fayl tanlash + yuklash + foiz. maxBytes — brauzerda oldindan tekshiruv (server baribir tekshiradi). */
export function FileButton({
  label,
  accept,
  endpoint,
  maxBytes,
  onDone,
  variant = 'secondary',
}: {
  label: string;
  accept: string;
  endpoint: string;
  maxBytes?: number;
  onDone: (res: unknown) => void;
  variant?: 'primary' | 'secondary';
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [error, setError] = useState<string>();

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(undefined);
    if (maxBytes && file.size > maxBytes) return setError(uz.errors.fileTooLarge(Math.round(maxBytes / 1024 / 1024)));
    setPct(0);
    try {
      onDone(await uploadFile(endpoint, file, setPct));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPct(null);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <input ref={input} type="file" accept={accept} hidden onChange={onChange} />
      <Button size="sm" variant={variant} disabled={pct !== null} onClick={() => input.current?.click()}>
        {pct !== null ? uz.lms.uploading(pct) : label}
      </Button>
      {error && <span className="text-xs text-alert-600">{error}</span>}
    </span>
  );
}
