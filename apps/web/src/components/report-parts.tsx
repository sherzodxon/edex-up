import { Card, cx } from './ui';

export function Section({ title, hint, children, className }: { title: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <Card className={cx('min-w-0 space-y-4', className)}>
      <div>
        <h2 className="text-lg">{title}</h2>
        {hint && <p className="text-xs text-ink-muted">{hint}</p>}
      </div>
      {children}
    </Card>
  );
}

/** Nomi, qiymati va ulush chizig'i (0..1) */
export function BarRow({ label, value, share, note, tone = 'brand' }: { label: string; value: string; share: number; note?: string; tone?: 'brand' | 'alert' }) {
  return (
    <li className="text-sm">
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <span className="min-w-0 font-medium break-words">{label}</span>
        <span className="shrink-0 text-ink-muted tabular-nums">{value}</span>
      </div>
      <div className="h-3 overflow-hidden rounded bg-sand-100">
        <div className={cx('h-full rounded', tone === 'alert' ? 'bg-alert-600' : 'bg-brand-600')} style={{ width: `${share * 100}%` }} />
      </div>
      {note && <p className="mt-1 text-xs text-alert-600">{note}</p>}
    </li>
  );
}

/** Qisqa variantlardan bittasini tanlash (davr, filtr) */
export function Pills<T extends string | number>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx('min-h-10 rounded-full px-4 text-sm font-medium ring-1 transition-colors', o.value === value ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-ink-soft ring-sand-200 hover:bg-sand-50')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
