'use client';

/**
 * Tasdiqlash/matn so'rash oynasi va tepadan chiqadigan xabarlar (toast). Brauzerning confirm/alert/prompt'i ishlatilmaydi.
 * Funksiyalar hook emas — istalgan joydan chaqiriladi; ko'rsatish `FeedbackHost` (Providers ichida).
 */
import { AlertTriangle, Bell, CheckCircle2, CircleAlert, HelpCircle, Info, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { uz } from '@edex/shared';
import { Button, cx, Input } from './ui';

type Tone = 'success' | 'error' | 'info' | 'notice';
type ToastItem = { id: number; tone: Tone; title?: string; text: string; onClick?: () => void };
type DialogOpts = { title?: string; message?: string; confirmLabel?: string; tone?: 'danger' | 'primary' };
type Dialog =
  | (DialogOpts & { kind: 'confirm'; resolve: (ok: boolean) => void })
  | (DialogOpts & { kind: 'prompt'; label?: string; defaultValue?: string; required?: boolean; resolve: (v: string | null) => void });

let state: { toasts: ToastItem[]; dialog: Dialog | null } = { toasts: [], dialog: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<typeof state>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
let seq = 0;

function push(tone: Tone, text: string, extra: { title?: string; onClick?: () => void } = {}) {
  const id = ++seq;
  set({ toasts: [...state.toasts.slice(-3), { id, tone, text, ...extra }] });
  setTimeout(() => dismiss(id), tone === 'error' ? 7000 : 4500);
}
const dismiss = (id: number) => set({ toasts: state.toasts.filter((x) => x.id !== id) });

export const toast = {
  success: (text: string, title: string = uz.common.success) => push('success', text, { title }),
  error: (e: unknown) => push('error', e instanceof Error ? e.message : typeof e === 'string' ? e : uz.errors.unknown, { title: uz.common.error }),
  info: (text: string, title?: string) => push('info', text, { title }),
  /** yangi bildirishnoma — bosilsa o'tadi */
  notice: (title: string, text: string, onClick?: () => void) => push('notice', text, { title, onClick }),
};

export function confirmDialog(opts: DialogOpts): Promise<boolean> {
  return new Promise((resolve) => set({ dialog: { kind: 'confirm', ...opts, resolve } }));
}

export function promptDialog(opts: DialogOpts & { label?: string; defaultValue?: string; required?: boolean }): Promise<string | null> {
  return new Promise((resolve) => set({ dialog: { kind: 'prompt', ...opts, resolve } }));
}

/** O'chirish kabi xavfli amal: tasdiqlansa `onYes`. */
export function ask(message: string, onYes: () => unknown, opts: DialogOpts = {}) {
  void confirmDialog({ title: uz.common.deleteTitle, tone: 'danger', confirmLabel: uz.common.delete, ...opts, message }).then((ok) => {
    if (ok) onYes();
  });
}

// ---------- Ko'rsatish ----------
const TONE: Record<Tone, { icon: LucideIcon; box: string; icon_: string }> = {
  success: { icon: CheckCircle2, box: 'ring-brand-500/40', icon_: 'bg-brand-50 text-brand-600' },
  error: { icon: CircleAlert, box: 'ring-alert-500/40', icon_: 'bg-alert-50 text-alert-600' },
  info: { icon: Info, box: 'ring-sand-300', icon_: 'bg-sand-100 text-ink-soft' },
  notice: { icon: Bell, box: 'ring-brand-500/40', icon_: 'bg-brand-600 text-white' },
};

function DialogView({ d }: { d: Dialog }) {
  const [value, setValue] = useState(d.kind === 'prompt' ? (d.defaultValue ?? '') : '');
  const [touched, setTouched] = useState(false);
  const okRef = useRef<HTMLButtonElement>(null);
  const danger = d.tone === 'danger';
  const close = (ok: boolean) => {
    set({ dialog: null });
    if (d.kind === 'confirm') d.resolve(ok);
    else d.resolve(ok ? value.trim() : null);
  };
  const submit = () => {
    if (d.kind === 'prompt' && d.required && !value.trim()) return setTouched(true);
    close(true);
  };
  useEffect(() => {
    if (d.kind === 'confirm') okRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });
  const Icon = danger ? AlertTriangle : HelpCircle;
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/30 backdrop-blur-[2px] sm:items-center sm:p-4" onClick={() => close(false)}>
      <form
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="fb-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="w-full animate-[fb-pop_180ms_ease-out] rounded-t-[2rem] bg-white p-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] shadow-2xl sm:max-w-md sm:rounded-[2rem]"
      >
        <div className="flex gap-4">
          <span className={cx('grid size-12 shrink-0 place-items-center rounded-2xl', danger ? 'bg-alert-50 text-alert-600' : 'bg-brand-50 text-brand-600')}>
            <Icon className="size-6" aria-hidden />
          </span>
          <div className="min-w-0 flex-1 space-y-1.5 pt-1">
            <h2 id="fb-title" className="text-xl leading-snug">
              {d.title ?? uz.common.confirmTitle}
            </h2>
            {d.message && <p className="text-sm whitespace-pre-line text-ink-soft">{d.message}</p>}
            {danger && d.kind === 'confirm' && <p className="text-xs text-ink-muted">{uz.common.irreversible}</p>}
          </div>
        </div>
        {d.kind === 'prompt' && (
          <label className="group/field mt-4 block space-y-1" data-invalid={touched && d.required && !value.trim() ? '' : undefined}>
            {d.label && <span className="text-sm font-medium text-ink-soft">{d.label}</span>}
            <Input autoFocus value={value} onChange={(e) => setValue(e.target.value)} />
            {touched && d.required && !value.trim() && <span className="block text-xs text-alert-600">{uz.common.required}</span>}
          </label>
        )}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => close(false)}>
            {uz.common.cancel}
          </Button>
          <Button
            ref={okRef}
            type="submit"
            variant={danger ? 'destructive' : 'primary'}
          >
            {d.confirmLabel ?? uz.common.yes}
          </Button>
        </div>
      </form>
    </div>
  );
}

export function FeedbackHost() {
  const s = useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => state,
    () => state,
  );
  return (
    <>
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-3 z-[90] flex flex-col items-center gap-2 px-3">
        {s.toasts.map((x) => {
          const T = TONE[x.tone];
          return (
            <div
              key={x.id}
              role={x.tone === 'error' ? 'alert' : 'status'}
              className={cx(
                'pointer-events-auto flex w-full max-w-md animate-[fb-drop_220ms_ease-out] items-start gap-3 rounded-2xl bg-white/95 p-3 pr-2 shadow-[0_18px_50px_-16px_rgba(15,26,10,0.45)] ring-1 backdrop-blur',
                T.box,
                x.onClick && 'cursor-pointer hover:bg-white',
              )}
              onClick={() => {
                if (!x.onClick) return;
                x.onClick();
                dismiss(x.id);
              }}
            >
              <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl', T.icon_)}>
                <T.icon className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1 py-0.5">
                {x.title && <div className="text-sm font-semibold">{x.title}</div>}
                <div className="text-sm break-words text-ink-soft">{x.text}</div>
              </div>
              <button
                type="button"
                aria-label={uz.common.close}
                onClick={(e) => {
                  e.stopPropagation();
                  dismiss(x.id);
                }}
                className="grid size-7 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-sand-100"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
      {s.dialog && <DialogView key={String(s.dialog.resolve)} d={s.dialog} />}
    </>
  );
}
