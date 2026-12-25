import type { LucideIcon } from 'lucide-react';
import { cx } from './ui';

const TONE = {
  brand: { card: 'from-brand-50', chip: 'bg-brand-600 text-white', mark: 'text-brand-600', fill: 'bg-brand-600', soft: 'bg-brand-200' },
  indigo: { card: 'from-indigo-50', chip: 'bg-indigo-600 text-white', mark: 'text-indigo-600', fill: 'bg-indigo-600', soft: 'bg-indigo-200' },
  amber: { card: 'from-amber-50', chip: 'bg-amber-600 text-white', mark: 'text-amber-600', fill: 'bg-amber-600', soft: 'bg-amber-200' },
  alert: { card: 'from-alert-50', chip: 'bg-alert-600 text-white', mark: 'text-alert-600', fill: 'bg-alert-600', soft: 'bg-alert-500/30' },
} as const;
export type StatTone = keyof typeof TONE;

/** Ulush bo'yicha rang: ≥80% yaxshi, ≥60% o'rta, qolgani past */
export const shareTone = (share: number): StatTone => (share >= 0.8 ? 'brand' : share >= 0.6 ? 'amber' : 'alert');

/**
 * Statistika kartasi (barcha panellar uchun bitta): raqam yolg'iz turmaydi — ulush chizig'i (`share` 0..1),
 * o'tgan davrlar (`bars`, oxirgisi — joriy) yoki izoh (`hint`) bilan. `hero` — sahifadagi bitta asosiy raqam, to'q fonda.
 */
export function StatCard({
  icon: Icon,
  label,
  value,
  tone = 'brand',
  hint,
  share,
  bars,
  hero,
  className,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  tone?: StatTone;
  hint?: React.ReactNode;
  share?: number | null;
  bars?: number[];
  hero?: boolean;
  className?: string;
}) {
  const c = TONE[tone];
  const max = Math.max(1, ...(bars ?? []));
  return (
    <div
      className={cx(
        'relative isolate flex min-w-0 flex-col overflow-hidden rounded-(--radius-card) p-4 sm:p-5',
        hero ? (tone === 'alert' ? 'bg-alert-600 text-white' : 'bg-brand-800 text-white') : cx('bg-white bg-linear-to-br to-white to-60% ring-1 ring-sand-200', c.card),
        className,
      )}
    >
      <Icon className={cx('absolute -right-4 -bottom-5 -z-10 size-24 -rotate-12', hero ? 'text-white/10' : cx(c.mark, 'opacity-[0.07]'))} strokeWidth={1.5} aria-hidden />
      <div className="flex items-center gap-2.5">
        <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl', hero ? 'bg-white/15 text-white' : c.chip)}>
          <Icon className="size-4.5" aria-hidden />
        </span>
        <span className={cx('min-w-0 text-sm leading-tight font-medium', hero ? 'text-white/85' : 'text-ink-muted')}>{label}</span>
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0 font-mono text-lg font-semibold tracking-tighter break-words tabular-nums sm:text-2xl sm:tracking-tight">{value}</div>
        {bars && (
          <div className="flex h-9 shrink-0 items-end gap-1 max-sm:hidden" aria-hidden>
            {bars.map((b, i) => (
              <span
                key={i}
                className={cx('w-1.5 rounded-t-sm', i === bars.length - 1 ? (hero ? 'bg-white' : c.fill) : hero ? 'bg-white/35' : c.soft)}
                style={{ height: `${Math.max(6, (Math.max(0, b) / max) * 100)}%` }}
              />
            ))}
          </div>
        )}
      </div>
      {share != null && (
        <div className={cx('mt-3 h-1.5 overflow-hidden rounded-full', hero ? 'bg-white/20' : 'bg-sand-200')} aria-hidden>
          <div className={cx('h-full rounded-full', hero ? 'bg-white' : c.fill)} style={{ width: `${Math.min(100, Math.max(0, share * 100))}%` }} />
        </div>
      )}
      {hint && <div className={cx('mt-2 text-xs', hero ? 'text-white/85' : 'text-ink-muted')}>{hint}</div>}
    </div>
  );
}
