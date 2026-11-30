'use client';

import { ChevronDown, ChevronLeft, Inbox, X, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { uz } from '@edex/shared';
import { LogoMark } from './brand/LogoMark';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md';
};

export function Button({ variant = 'primary', size = 'md', className, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 font-semibold tracking-tight transition-colors duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' ? 'min-h-8 rounded-lg px-3 text-xs' : 'min-h-11 rounded-xl px-5 text-sm',
        variant === 'primary' && 'bg-brand-600 text-white shadow-[0_10px_30px_-12px_rgba(51,117,0,0.6)] hover:bg-brand-700 active:bg-brand-700',
        variant === 'secondary' && 'bg-white text-ink ring-1 ring-sand-200 hover:bg-sand-100',
        variant === 'danger' && 'bg-alert-50 text-alert-600 hover:ring-1 hover:ring-alert-500/30',
        variant === 'ghost' && 'text-ink-muted hover:bg-sand-100',
        className,
      )}
    />
  );
}

const control =
  'min-h-11 w-full rounded-xl bg-white px-4 py-2 text-sm text-ink ring-1 ring-sand-200 outline-none transition-shadow duration-200 placeholder:text-sand-400 focus:ring-2 focus:ring-brand-500';

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(control, className)} />;
}

export function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={cx('relative block', className)}>
      <select {...props} className={cx(control, 'cursor-pointer appearance-none pr-10')} />
      <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-muted" />
    </span>
  );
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

export function EmptyState({ icon: Icon = Inbox, text, action }: { icon?: LucideIcon; text: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-(--radius-card) bg-white px-6 py-12 text-center ring-1 ring-sand-200">
      <span className="grid size-12 place-items-center rounded-2xl bg-sand-100 text-ink-muted">
        <Icon className="size-6" aria-hidden />
      </span>
      <p className="text-sm text-ink-muted">{text}</p>
      {action}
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
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1">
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

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // ichma-ich oynalarda faqat eng ustidagisi yopiladi
    const onKey = (e: KeyboardEvent) => {
      const all = document.querySelectorAll('[role=dialog]');
      if (e.key === 'Escape' && all[all.length - 1] === ref.current) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 backdrop-blur-[2px] sm:items-center sm:p-4" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx(
          'max-h-[92dvh] w-full overflow-y-auto rounded-t-[2rem] bg-white p-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] shadow-2xl sm:rounded-[2rem] sm:p-8',
          wide ? 'sm:max-w-3xl' : 'sm:max-w-lg',
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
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
    <div className={cx('flex items-center justify-center p-6 text-sm text-sand-500', full && 'min-h-dvh')}>
      {uz.common.loading}
    </div>
  );
}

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
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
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
      <span className="text-right font-medium">{value || uz.common.none}</span>
    </div>
  );
}

export { cx };
