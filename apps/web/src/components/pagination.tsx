'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { pageNumbers, uz } from '@edex/shared';
import { cx } from './ui';

const t = uz.common;
const btn = 'grid h-9 min-w-9 place-items-center rounded-lg px-2 text-sm tabular-nums transition disabled:opacity-40';

type Props = { page: number; pageSize: number; total: number; onPage: (page: number) => void };

/**
 * Sahifa raqamlari. Bitta sahifaga sig'sa ko'rinmaydi; ro'yxat qisqarib joriy sahifa yo'qolsa — oxirgisiga o'tadi.
 * Ro'yxatdan keyin (qo'shni element qilib) qo'yiladi: sahifa almashsa ekran ro'yxat boshiga qaytadi.
 */
export function Pagination({ page, pageSize, total, onPage }: Props) {
  const nav = useRef<HTMLElement>(null);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  useEffect(() => {
    if (page > pages) onPage(pages);
  });
  if (pages === 1) return null;
  const go = (n: number) => {
    onPage(n);
    const top = nav.current?.previousElementSibling?.getBoundingClientRect().top ?? 0;
    if (top < 0) window.scrollBy({ top: top - 80 });
  };
  return (
    <nav ref={nav} aria-label={t.pages} className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-ink-muted">
      <span className="tabular-nums">{t.rangeOf((page - 1) * pageSize + 1, Math.min(page * pageSize, total), total)}</span>
      <div className="flex items-center gap-0.5 sm:gap-1">
        <button type="button" className={cx(btn, 'hover:bg-sand-100')} disabled={page <= 1} aria-label={t.prev} title={t.prev} onClick={() => go(page - 1)}>
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        {pageNumbers(page, pages).map((n, i) =>
          n === null ? (
            <span key={`gap${i}`} className="px-0.5" aria-hidden>
              …
            </span>
          ) : (
            <button
              key={n}
              type="button"
              aria-label={t.page(n)}
              aria-current={n === page ? 'page' : undefined}
              onClick={() => n !== page && go(n)}
              className={cx(btn, n === page ? 'bg-brand-600 font-semibold text-white' : 'text-ink hover:bg-sand-100')}
            >
              {n}
            </button>
          ),
        )}
        <button type="button" className={cx(btn, 'hover:bg-sand-100')} disabled={page >= pages} aria-label={t.next} title={t.next} onClick={() => go(page + 1)}>
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
    </nav>
  );
}

/** To'liq yuklangan ro'yxatni sahifalash. `reset` — filtr qiymati: o'zgarsa birinchi sahifaga qaytadi. */
export function usePaged<T>(items: T[], reset = '', pageSize = 30) {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [reset]);
  return { rows: items.slice((page - 1) * pageSize, page * pageSize), pager: { page, pageSize, total: items.length, onPage: setPage } };
}
