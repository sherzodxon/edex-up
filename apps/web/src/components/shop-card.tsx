'use client';

import { Gem, Gift, ImagePlus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { uz, type ShopItem } from '@edex/shared';
import { api, uploadFile } from '@/lib/api';
import { toast } from './feedback';
import { Button, cx, DotsLoader } from './ui';

const s = uz.shop;

/** Mahsulot rasmi (yo'q bo'lsa brend fonida sovg'a ikonkasi). */
export function ShopImage({ item, className }: { item: Pick<ShopItem, 'imagePath' | 'name'>; className?: string }) {
  return item.imagePath ? (
    <img src={`/api${item.imagePath}`} alt={item.name} className={cx('size-full object-cover', className)} />
  ) : (
    <span className={cx('grid size-full place-items-center bg-gradient-to-br from-brand-50 to-sand-100 text-brand-600', className)} aria-hidden>
      <Gift className="size-1/3 max-h-16 max-w-16" strokeWidth={1.5} />
    </span>
  );
}

/** O'quvchi do'koni: rasmli mahsulot kartasi. */
export function ShopCard({ item, balance, blocked, onBuy }: { item: ShopItem; balance: number; /** qarz sababli do'kon yopiq */ blocked?: boolean; onBuy: () => void }) {
  const out = item.stock === 0;
  const need = item.price - balance;
  return (
    <article className="group flex flex-col overflow-hidden rounded-(--radius-card) bg-white ring-1 ring-sand-200 transition hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-20px_rgba(15,26,10,0.35)]">
      <div className="relative aspect-square overflow-hidden">
        <ShopImage item={item} className="transition duration-300 group-hover:scale-[1.03]" />
        {(out || (item.stock !== null && item.stock <= 5)) && (
          <span className={cx('absolute top-2 left-2 rounded-full px-2.5 py-1 text-xs font-semibold shadow-sm', out ? 'bg-alert-600 text-white' : 'bg-white/95 text-amber-700')}>
            {out ? s.outOfStock : s.left(item.stock!)}
          </span>
        )}
        <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 font-mono text-sm font-semibold text-brand-800 shadow-sm">
          <Gem className="size-3.5 text-brand-600" aria-hidden />
          {item.price}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="line-clamp-2 text-sm leading-snug font-semibold">{item.name}</h3>
        {item.description && <p className="line-clamp-2 text-xs text-ink-muted">{item.description}</p>}
        <Button size="sm" className="mt-auto w-full" disabled={out || need > 0 || blocked} onClick={onBuy}>
          {out ? s.outOfStock : need > 0 ? s.needMore(need) : s.buy}
        </Button>
      </div>
    </article>
  );
}

/** Admin: jadvaldagi rasm katakchasi — bosilsa yuklanadi/almashtiriladi. */
export function ShopImageCell({ item, onChange }: { item: ShopItem; onChange: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const upload = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      await uploadFile(`/admin/coins/shop/items/${item.id}/image`, f);
      toast.success(uz.common.saved);
      onChange();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };
  return (
    <span className="flex items-center gap-2">
      <button
        type="button"
        title={s.imageHint}
        aria-label={item.imagePath ? s.changeImage : s.uploadImage}
        onClick={() => input.current?.click()}
        className="relative size-14 shrink-0 overflow-hidden rounded-xl ring-1 ring-sand-200 hover:ring-brand-500"
      >
        <ShopImage item={item} />
        <span className="absolute inset-0 grid place-items-center bg-ink/40 text-white opacity-0 transition hover:opacity-100">
          {busy ? <DotsLoader className="size-5" /> : <ImagePlus className="size-5" />}
        </span>
      </button>
      {item.imagePath && (
        <Button
          size="sm"
          variant="ghost"
          className="size-8 px-0"
          aria-label={s.removeImage}
          onClick={() => api.delete(`/admin/coins/shop/items/${item.id}/image`).then(onChange).catch(toast.error)}
        >
          <Trash2 className="size-4" aria-hidden />
        </Button>
      )}
      <input ref={input} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => upload(e.target.files?.[0])} />
    </span>
  );
}
