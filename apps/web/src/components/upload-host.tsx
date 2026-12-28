'use client';

import { ChevronDown, Upload as UploadIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { uz } from '@edex/shared';
import { useUploads } from '@/lib/uploads';

/** Fonda ketayotgan katta yuklashlar (dars videosi): qaysi sahifada bo'lsa ham pastda ko'rinadi. */
export function UploadHost() {
  const items = useUploads().filter((u) => u.background);
  const busy = items.length > 0;
  const [small, setSmall] = useState(false);
  // sahifa yopilsa yoki yangilansa yuklash uziladi — brauzer so'rab oladi
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  if (!busy) return null;
  // yig'ilgani chatning yozish maydonini to'smasin — undan balandroqda
  if (small)
    return (
      <button
        type="button"
        onClick={() => setSmall(false)}
        aria-label={uz.lms.uploadsTitle}
        className="fixed right-3 bottom-24 z-[70] inline-flex h-10 items-center gap-2 rounded-full bg-white px-3.5 text-sm font-semibold text-brand-700 tabular-nums shadow-[0_12px_32px_-12px_rgba(15,26,10,0.45)] ring-1 ring-sand-200 hover:bg-sand-50"
      >
        <UploadIcon className="size-4" aria-hidden />
        {Math.min(...items.map((u) => u.pct))}%
      </button>
    );
  return (
    <section
      aria-label={uz.lms.uploadsTitle}
      className="fixed inset-x-3 bottom-[max(env(safe-area-inset-bottom),0.75rem)] z-[70] space-y-3 rounded-2xl bg-white p-4 shadow-[0_18px_50px_-16px_rgba(15,26,10,0.45)] ring-1 ring-sand-200 sm:left-auto sm:w-80"
    >
      {items.map((u) => (
        <div key={u.endpoint} className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
            <UploadIcon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold" title={u.name}>
              {u.name}
            </div>
            <div className="text-xs text-ink-muted tabular-nums">{u.pct < 100 ? uz.lms.uploading(u.pct) : uz.lms.uploadSaving}</div>
            <div role="progressbar" aria-label={u.name} aria-valuenow={u.pct} aria-valuemin={0} aria-valuemax={100} className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sand-100">
              <div className="h-full rounded-full bg-brand-600 transition-[width]" style={{ width: `${u.pct}%` }} />
            </div>
          </div>
        </div>
      ))}
      <div className="flex items-end gap-2">
        <p className="flex-1 text-xs text-ink-muted">{uz.lms.uploadKeepOpen}</p>
        <button type="button" onClick={() => setSmall(true)} aria-label={uz.lms.uploadsHide} title={uz.lms.uploadsHide} className="grid size-9 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-sand-100">
          <ChevronDown className="size-4" aria-hidden />
        </button>
      </div>
    </section>
  );
}
