import { ArrowDownRight, ArrowUpRight, ChevronRight, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { percentChange, uz, type PeriodValue } from '@edex/shared';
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

/** Oldingi davrga nisbatan o'zgarish: `down` — kamayishi yaxshi ko'rsatkich (xarajat, chiqqanlar), `points` — foizli ko'rsatkich (0..100) */
export type StatDelta = PeriodValue & { down?: boolean; points?: boolean; format?: (n: number) => string };

function Delta({ d, hero }: { d: StatDelta; hero?: boolean }) {
  const diff = d.value - d.prev;
  const pct = percentChange(d.value, d.prev);
  const text = d.points ? uz.dash.points(Math.abs(diff)) : pct === null ? null : `${Math.abs(pct)}%`;
  const Icon = diff > 0 ? ArrowUpRight : ArrowDownRight;
  const good = diff > 0 !== !!d.down;
  return (
    <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
      {diff !== 0 && text && (
        <span className={cx('inline-flex items-center gap-0.5 rounded-full py-0.5 pr-2 pl-1 font-semibold tabular-nums', hero ? 'bg-white/20' : good ? 'bg-brand-100 text-brand-800' : 'bg-alert-50 text-alert-600')}>
          <Icon className="size-3.5" aria-hidden />
          <span className="sr-only">{diff > 0 ? '+' : '−'}</span>
          {text}
        </span>
      )}
      {diff === 0 ? uz.dash.same : uz.dash.before((d.format ?? String)(d.prev))}
    </span>
  );
}

/**
 * Statistika kartasi (barcha panellar uchun bitta): raqam yolg'iz turmaydi — ulush chizig'i (`share` 0..1),
 * o'tgan davrlar (`bars`, oxirgisi — joriy) yoki izoh (`hint`) bilan. `hero` — sahifadagi bitta asosiy raqam, to'q fonda.
 * `delta` — oldingi davr bilan solishtirish. `href` yoki `onClick` berilsa karta bosiladi.
 */
export function StatCard({
  icon: Icon,
  label,
  value,
  tone = 'brand',
  hint,
  share,
  bars,
  delta,
  hero,
  href,
  onClick,
  className,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  tone?: StatTone;
  hint?: React.ReactNode;
  share?: number | null;
  bars?: number[];
  delta?: StatDelta;
  hero?: boolean;
  href?: string;
  onClick?: () => void;
  className?: string;
}) {
  const c = TONE[tone];
  const max = Math.max(1, ...(bars ?? []));
  const cls = cx(
        'group relative isolate flex min-w-0 flex-col overflow-hidden rounded-(--radius-card) p-4 sm:p-5',
        hero ? (tone === 'alert' ? 'bg-alert-600 text-white' : 'bg-brand-800 text-white') : cx('bg-white bg-linear-to-br to-white to-60% ring-1 ring-sand-200', c.card),
        (href || onClick) && cx('text-left transition hover:shadow-[0_14px_30px_-18px_rgba(15,26,10,0.45)] focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none', !hero && 'hover:ring-sand-400'),
        className,
  );
  const content = (
    <>
      <Icon className={cx('absolute -right-4 -bottom-5 -z-10 size-24 -rotate-12', hero ? 'text-white/10' : cx(c.mark, 'opacity-[0.07]'))} strokeWidth={1.5} aria-hidden />
      {/* tor kartada nom ikonka ostiga tushadi — so'z o'rtasidan bo'linmasin */}
      <div className="relative flex flex-wrap items-center gap-2.5">
        <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl', hero ? 'bg-white/15 text-white' : c.chip)}>
          <Icon className="size-4.5" aria-hidden />
        </span>
        <span className={cx('min-w-0 grow basis-28 text-sm leading-tight font-medium', (href || onClick) && 'pr-5', hero ? 'text-white/85' : 'text-ink-muted')}>{label}</span>
        {(href || onClick) && <ChevronRight className="absolute top-2.5 right-0 size-4 opacity-40 transition group-hover:translate-x-0.5 group-hover:opacity-80" aria-hidden />}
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
      {delta && (
        <div className={cx('mt-2 text-xs', hero ? 'text-white/85' : 'text-ink-muted')}>
          <Delta d={delta} hero={hero} />
        </div>
      )}
      {hint && <div className={cx('mt-2 text-xs', hero ? 'text-white/85' : 'text-ink-muted')}>{hint}</div>}
    </>
  );
  if (href) return <Link href={href} className={cls}>{content}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={cls}>{content}</button>;
  return <div className={cls}>{content}</div>;
}
