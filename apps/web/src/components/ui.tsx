'use client';

import { ChevronLeft, Eye, EyeOff, Inbox, X, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { Children, isValidElement, useEffect, useRef, useState } from 'react';
import { uz } from '@edex/shared';
import { LogoMark } from './brand/LogoMark';
import { LineLoader } from './loaders';
import { DateInput, isPickerType, ListSelect } from './pickers';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type ButtonProps = React.ComponentProps<'button'> & {
  /** danger — yumshoq (qatordagi o'chirish), destructive — to'q qizil (tasdiqlash oynasida) */
  variant?: 'primary' | 'secondary' | 'danger' | 'destructive' | 'ghost';
  size?: 'sm' | 'md';
  /** kichik ekranda ham matn qolsin (odatda ikonkali tugmada faqat ikonka qoladi) */
  keepLabel?: boolean;
};

/** Ikonka + matn: kichik ekranda (<640px) yoki `.icon-only` ichida matn yashiriladi, lekin title/aria-label bo'lib qoladi */
function compactChildren(children: React.ReactNode) {
  const parts = Children.toArray(children);
  const text = parts.filter((p) => typeof p === 'string' || typeof p === 'number').join('').trim();
  // ikonka — aria-hidden'li element (badge yoki boshqa element bo'lsa matn yashirilmaydi)
  const icon = parts.some((p) => isValidElement<{ 'aria-hidden'?: unknown }>(p) && !!p.props['aria-hidden']);
  if (!text || !icon) return null;
  return { text, children: parts.map((p, i) => (typeof p === 'string' || typeof p === 'number' ? <span key={`t${i}`} className="in-[.icon-only]:sr-only max-sm:sr-only max-sm:in-[.keep-labels]:not-sr-only">{p}</span> : p)) };
}

export function Button({ variant = 'primary', size = 'md', className, keepLabel, children, ...props }: ButtonProps) {
  // to'liq kenglikdagi tugma (masalan «Chiqish») — matn doim qoladi
  const compact = keepLabel || className?.includes('w-full') ? null : compactChildren(children);
  return (
    <button
      type="button"
      title={compact?.text}
      aria-label={compact ? (props['aria-label'] ?? compact.text) : undefined}
      {...props}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 font-semibold tracking-tight transition-colors duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' ? 'min-h-8 rounded-lg text-xs' : 'min-h-11 rounded-xl text-sm',
        // Tailwind'da ikkita px-* (yoki rang) to'qnashsa className yutishi kafolatlanmagan — chaqiruvchi bergan bo'lsa standarti qo'yilmaydi
        !/(^|\s)px-/.test(className ?? '') && (size === 'sm' ? 'px-3' : 'px-5'),
        variant === 'primary' && 'bg-brand-600 text-white shadow-[0_10px_30px_-12px_rgba(51,117,0,0.6)] hover:bg-brand-700 active:bg-brand-700',
        variant === 'secondary' && 'bg-white text-ink ring-1 ring-sand-200 hover:bg-sand-100',
        variant === 'danger' && 'bg-alert-50 text-alert-600 hover:ring-1 hover:ring-alert-500/30',
        variant === 'destructive' && 'bg-alert-600 text-white shadow-[0_10px_30px_-12px_rgba(168,52,34,0.6)] hover:bg-alert-500',
        variant === 'ghost' && cx('hover:bg-sand-100', !/(^|\s)text-alert-/.test(className ?? '') && 'text-ink-muted'),
        compact && (size === 'sm' ? 'in-[.icon-only]:min-w-8 in-[.icon-only]:px-2 max-sm:min-w-8 max-sm:px-2' : 'max-sm:min-w-11 max-sm:px-3'),
        className,
      )}
    >
      {compact?.children ?? children}
    </button>
  );
}

/** Field xato bo'lsa (data-invalid) yoki aria-invalid — qizil chegara. */
export const control =
  'min-h-11 w-full rounded-xl bg-white px-4 py-2 text-sm text-ink ring-1 ring-sand-200 outline-none transition-shadow duration-200 placeholder:text-sand-400 focus:ring-2 focus:ring-brand-500 disabled:cursor-not-allowed disabled:bg-sand-50 disabled:text-sand-500 aria-invalid:ring-2 aria-invalid:ring-alert-500 group-data-invalid/field:ring-2 group-data-invalid/field:ring-alert-500 aria-invalid:focus:ring-alert-500 group-data-invalid/field:focus:ring-alert-500';

/** type=password — ko'z tugmasi bilan; date/month/time/datetime-local — flatpickr. */
export function Input({ className, type, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  if (type === 'password') return <PasswordInput className={className} {...props} />;
  if (isPickerType(type)) return <DateInput type={type} className={className} {...props} />;
  return <input type={type} {...props} className={cx(control, className)} />;
}

function PasswordInput({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <span className={cx('relative block', className)}>
      <input {...props} type={show ? 'text' : 'password'} className={cx(control, 'pr-12')} />
      <button
        type="button"
        onClick={() => setShow(!show)}
        aria-label={show ? uz.common.hidePassword : uz.common.showPassword}
        aria-pressed={show}
        className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-ink-muted hover:bg-sand-100 hover:text-ink"
      >
        {show ? <EyeOff className="size-4.5" aria-hidden /> : <Eye className="size-4.5" aria-hidden />}
      </button>
    </span>
  );
}

/** Pul (so'm): 100 000 ko'rinishida yoziladi, qiymat — faqat raqamlar (boshida "-" bo'lishi mumkin). */
export const formatThousands = (v: string) => v.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
export function MoneyInput({
  value,
  onValue,
  className,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & { value: string; onValue: (digits: string) => void }) {
  return (
    <span className={cx('relative block', className)}>
      <input
        {...props}
        inputMode="numeric"
        value={formatThousands(value)}
        onChange={(e) => onValue(e.target.value.replace(/(?!^-)[^\d]/g, ''))}
        className={cx(control, 'pr-14 font-mono tabular-nums')}
      />
      <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-xs text-ink-muted">{uz.common.som}</span>
    </span>
  );
}

/** Ochiladigan ro'yxat (oddiy select o'rniga). API — select bilan bir xil: value, onChange(e.target.value), <option>. */
export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <ListSelect {...props} />;
}

/** Yoqish/o'chirish (checkbox o'rniga). Klaviatura: Space/Enter. */
export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
}) {
  const sw = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'bg-brand-600' : 'bg-sand-300',
      )}
    >
      <span
        className={cx(
          'inline-block size-5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-(--ease-calm)',
          checked ? 'translate-x-6' : 'translate-x-1',
        )}
      />
    </button>
  );
  if (!label) return sw;
  return (
    <div className="flex items-center justify-between gap-4 py-1.5">
      <div className="min-w-0">
        <div className="text-sm font-medium text-ink">{label}</div>
        {description && <div className="text-xs text-ink-muted">{description}</div>}
      </div>
      {sw}
    </div>
  );
}

/** Ro'yxatdan tanlash qatori (bir nechta tanlov): butun qator bosiladi. */
export function SelectRow({
  selected,
  onToggle,
  children,
  right,
}: {
  selected: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected}
      onClick={onToggle}
      className={cx(
        'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left ring-1 transition-colors',
        selected ? 'bg-brand-50 ring-brand-500' : 'bg-white ring-sand-200 hover:bg-sand-50',
      )}
    >
      <span className="flex min-w-0 items-center gap-3">
        <span
          className={cx(
            'grid size-5 shrink-0 place-items-center rounded-md ring-1 transition-colors',
            selected ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white ring-sand-300',
          )}
        >
          {selected && (
            <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
              <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </span>
        <span className="min-w-0 truncate text-sm font-medium">{children}</span>
      </span>
      {right}
    </button>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-ink-muted hover:text-brand-700">
      <ChevronLeft className="size-4" aria-hidden />
      {label}
    </Link>
  );
}

/** Bo'sh holat rasmi: brend ranglarida kartalar to'plami, ustida mavzu ikonkasi. */
function EmptyArt({ icon: Icon, small }: { icon: LucideIcon; small?: boolean }) {
  return (
    <span className={cx('relative block', small ? 'h-20 w-28' : 'h-28 w-40')} aria-hidden>
      <svg viewBox="0 0 160 112" className="absolute inset-0 size-full">
        <ellipse cx="80" cy="100" rx="56" ry="7" className="fill-sand-200/70" />
        <path d="M22 54c0-26 22-44 52-44 34 0 64 14 64 42 0 26-24 40-58 40S22 80 22 54Z" className="fill-brand-50" />
        <rect x="44" y="30" width="62" height="50" rx="10" transform="rotate(-8 75 55)" className="fill-white stroke-sand-200" strokeWidth="2" />
        <rect x="54" y="26" width="62" height="50" rx="10" transform="rotate(6 85 51)" className="fill-white stroke-sand-300" strokeWidth="2" />
        <rect x="66" y="42" width="30" height="5" rx="2.5" className="fill-sand-200" />
        <rect x="66" y="53" width="22" height="5" rx="2.5" className="fill-sand-100" />
        <path d="M128 20l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5Z" className="fill-brand-500" />
        <circle cx="30" cy="28" r="4" className="fill-amber-200" />
        <circle cx="140" cy="70" r="3" className="fill-brand-200" />
      </svg>
      <span className={cx('absolute grid place-items-center rounded-2xl bg-brand-600 text-white shadow-[0_10px_24px_-10px_rgba(51,117,0,0.7)]', small ? 'right-3 bottom-3 size-9' : 'right-4 bottom-4 size-11')}>
        <Icon className={small ? 'size-4.5' : 'size-5'} />
      </span>
    </span>
  );
}

/** Bo'sh holat: rasm + matn (+ amal). `bare` — karta ichida (chegarasiz), `small` — ixcham. */
export function EmptyState({
  icon = Inbox,
  text,
  hint,
  action,
  bare,
  small,
}: {
  icon?: LucideIcon;
  text: string;
  hint?: string;
  action?: React.ReactNode;
  bare?: boolean;
  small?: boolean;
}) {
  return (
    <div className={cx('flex flex-col items-center gap-2 text-center', small ? 'px-4 py-6' : 'px-6 py-10', !bare && 'rounded-(--radius-card) bg-white ring-1 ring-sand-200')}>
      <EmptyArt icon={icon} small={small} />
      <p className={cx('font-medium text-ink-soft', small ? 'text-sm' : 'text-base')}>{text}</p>
      {hint && <p className="max-w-sm text-xs text-ink-muted">{hint}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} {...props} className={cx(control, className)} />;
}

export function Field({
  label,
  error,
  hint,
  invalid,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  /** xato matnisiz qizil chegara (masalan login) */
  invalid?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="group/field block space-y-1" data-invalid={error || invalid ? '' : undefined}>
      <span className="text-sm font-medium text-ink-soft">{label}</span>
      {children}
      {error ? (
        <span className="block text-xs text-alert-600">{error}</span>
      ) : (
        hint && <span className="block text-xs text-sand-500">{hint}</span>
      )}
    </label>
  );
}

export function Modal({ title, onClose, children, wide, full }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean; /** keng jadval uchun */ full?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    // ichma-ich oynalarda faqat eng ustidagisi yopiladi
    const onKey = (e: KeyboardEvent) => {
      const all = document.querySelectorAll('[role=dialog]');
      // ochiq kalendar yoki ro'yxat bo'lsa Escape faqat uni yopadi (capture — ular yopilishidan oldin tekshiriladi)
      if (document.querySelector('.flatpickr-calendar.open, [data-popover]')) return;
      if (e.key === 'Escape' && all[all.length - 1] === ref.current) onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 backdrop-blur-[2px] sm:items-center sm:p-4" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx(
          'max-h-[94dvh] w-full overflow-y-auto rounded-t-[2rem] bg-white p-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] shadow-2xl sm:rounded-[2rem] sm:p-8',
          full ? 'sm:max-w-7xl' : wide ? 'sm:max-w-4xl' : 'sm:max-w-xl',
        )}
        onClick={(e) => e.stopPropagation()}
        onScroll={(e) => e.target === e.currentTarget && setScrolled(e.currentTarget.scrollTop > 4)}
      >
        {/* aylantirilganda mazmun tepada xiralashib yo'qoladi (keskin kesilmaydi) */}
        <div aria-hidden className="pointer-events-none sticky -top-6 z-20 -mx-6 -mt-6 mb-6 h-0 sm:-top-8 sm:-mx-8 sm:-mt-8 sm:mb-8 print:hidden">
          {/* pog'onali blur: tepada kuchli, pastga qarab kuchsiz — cheti bilinmaydi */}
          {['h-16 backdrop-blur-[0.5px]', 'h-12 backdrop-blur-[1.5px]', 'h-8 backdrop-blur-[4px]', 'h-16 bg-linear-to-b from-white from-10% to-transparent'].map((layer) => (
            <div key={layer} className={cx('absolute inset-x-0 top-0 transition-opacity duration-200', layer, scrolled ? 'opacity-100' : 'opacity-0')} />
          ))}
        </div>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-2xl tracking-tight">{title}</h2>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label={uz.common.close} className="size-9 px-0">
            <X className="size-5" aria-hidden />
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Spinner({ full }: { full?: boolean }) {
  return (
    <div role="status" className={cx('sk-in flex items-center justify-center p-8', full && 'min-h-dvh')}>
      <LineLoader />
      <span className="sr-only">{uz.common.loading}</span>
    </div>
  );
}
export { DotsLoader, Skeleton } from './loaders';

export function Badge({ tone = 'slate', children }: { tone?: 'green' | 'amber' | 'red' | 'slate' | 'brand'; children: React.ReactNode }) {
  const tones = {
    green: 'bg-brand-50 text-brand-700',
    amber: 'bg-amber-50 text-amber-700',
    red: 'bg-alert-50 text-alert-600',
    slate: 'bg-sand-100 text-ink-muted',
    brand: 'bg-brand-50 text-brand-700',
  };
  return <span className={cx('inline-flex rounded-full px-2 py-0.5 text-xs font-medium', tones[tone])}>{children}</span>;
}

export function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cx('rounded-(--radius-card) bg-white p-5 ring-1 ring-sand-200', className)}>{children}</div>;
}

export function PageHeader({ title, actions }: { title: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl tracking-tight">{title}</h1>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Brand tile: yashil fonda oq qalqon (ilova ikonkasi bilan bir xil). */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx('grid shrink-0 place-items-center rounded-[28%] bg-brand-500', className)}>
      <LogoMark variant="brand" title={uz.appName} className="h-[62%] w-auto" />
    </span>
  );
}

export function ErrorText({ children }: { children?: React.ReactNode }) {
  return children ? <p className="rounded-xl bg-alert-50 p-3 text-sm text-alert-600">{children}</p> : null;
}

/** Ma'lumot qatori: label — qiymat */
export function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-sand-100 py-2 text-sm last:border-0">
      <span className="text-sand-500">{label}</span>
      <span className="min-w-0 text-right font-medium break-words">{value || uz.common.none}</span>
    </div>
  );
}

/** Bitta variantni tanlash kartasi (`role="radiogroup"` ichida) */
export function Choice({ selected, onPick, children, className }: { selected: boolean; onPick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onPick}
      className={cx('min-h-11 rounded-xl px-3 py-2 text-left text-sm ring-1 transition-colors', selected ? 'bg-brand-50 ring-2 ring-brand-500' : 'bg-white ring-sand-200 hover:bg-sand-50', className)}
    >
      {children}
    </button>
  );
}

export { cx };

/** Odam rasmi: rasm bo'lsa — rasm, aks holda ism bosh harflari (brend rangida). */
export function PersonAvatar({ name, src, size = 40, onClick, label }: { name: string; src?: string | null; size?: number; onClick?: () => void; label?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const body = src ? (
    <img src={`/api${src}`} alt="" className="size-full object-cover" loading="lazy" />
  ) : (
    <span className="grid size-full place-items-center bg-brand-50 font-semibold text-brand-700" style={{ fontSize: size * 0.36 }}>
      {initials}
    </span>
  );
  const cls = 'block shrink-0 overflow-hidden rounded-[30%] ring-1 ring-sand-200';
  return onClick ? (
    <button type="button" onClick={onClick} aria-label={label ?? name} className={cx(cls, 'transition hover:ring-2 hover:ring-brand-500')} style={{ width: size, height: size }}>
      {body}
    </button>
  ) : (
    <span className={cls} style={{ width: size, height: size }}>
      {body}
    </span>
  );
}
