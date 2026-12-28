'use client';

import { useRef, useState } from 'react';
import { uz } from '@edex/shared';
import { startUpload, useUploads } from '@/lib/uploads';
import { toast } from '../feedback';
import { Button } from '../ui';

/** Fayl tanlash + yuklash + foiz. maxBytes — brauzerda oldindan tekshiruv (server baribir tekshiradi).
 * `background` — katta fayl: boshqa sahifaga o'tilsa ham jarayon `UploadHost` kartasida, natija esa toast'da ko'rinadi. */
export function FileButton({
  label,
  accept,
  endpoint,
  maxBytes,
  onDone,
  variant = 'secondary',
  background = false,
}: {
  label: string;
  accept: string;
  endpoint: string;
  maxBytes?: number;
  onDone: (res: unknown) => void;
  variant?: 'primary' | 'secondary';
  background?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const pct = useUploads().find((u) => u.endpoint === endpoint)?.pct ?? null;
  const [error, setError] = useState<string>();

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(undefined);
    if (maxBytes && file.size > maxBytes) return setError(uz.errors.fileTooLarge(Math.round(maxBytes / 1024 / 1024)));
    try {
      onDone(await startUpload(endpoint, file, background));
      if (background) toast.success(uz.lms.uploadDone(file.name));
    } catch (err) {
      setError((err as Error).message);
      if (background) toast.error(err); // tugma bu paytda yopilgan bo'lishi mumkin
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <input ref={input} type="file" accept={accept} hidden onChange={onChange} />
      <Button size="sm" variant={variant} disabled={pct !== null} onClick={() => input.current?.click()}>
        {pct === null ? label : pct < 100 ? uz.lms.uploading(pct) : uz.lms.uploadSaving}
      </Button>
      {error && <span className="text-xs text-alert-600">{error}</span>}
    </span>
  );
}
