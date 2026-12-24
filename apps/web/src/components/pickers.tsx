'use client';

import 'flatpickr/dist/flatpickr.min.css';
import 'flatpickr/dist/plugins/monthSelect/style.css';
import type { Instance } from 'flatpickr/dist/types/instance';
import type { Options } from 'flatpickr/dist/types/options';
import { CalendarDays, Check, ChevronDown, Clock } from 'lucide-react';
import { Children, isValidElement, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { uz } from '@edex/shared';
import { control, cx } from './ui';

// ---------- Sana / oy / vaqt (flatpickr) ----------
const PICKER_TYPES = ['date', 'month', 'time', 'datetime-local'] as const;
type PickerType = (typeof PICKER_TYPES)[number];
export const isPickerType = (t: string | undefined): t is PickerType => PICKER_TYPES.includes(t as PickerType);

/** Qiymat formati native input bilan bir xil (YYYY-MM-DD, YYYY-MM, HH:mm, YYYY-MM-DDTHH:mm) — chaqiruvchilar o'zgarmaydi. */
export function DateInput({
  type,
  value,
  onChange,
  min,
  max,
  disabled,
  className,
  'aria-label': ariaLabel,
  placeholder,
  id,
  name,
}: React.InputHTMLAttributes<HTMLInputElement> & { type: PickerType }) {
  const ref = useRef<HTMLInputElement>(null);
  const fp = useRef<Instance | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const str = value == null ? '' : String(value);
  const strRef = useRef(str);
  strRef.current = str;
  // yashirin input qiymatini faqat flatpickr yozadi: defaultValue o'zgarsa React uni o'zi yangilab, pastdagi solishtiruv buziladi
  const [initial] = useState(str);

  useEffect(() => {
    let dead = false;
    (async () => {
      const [{ default: flatpickr }, { UzbekLatin }, { default: monthSelect }] = await Promise.all([
        import('flatpickr'),
        import('flatpickr/dist/l10n/uz_latn'),
        import('flatpickr/dist/plugins/monthSelect'),
      ]);
      if (dead || !ref.current) return;
      const base: Partial<Options> = {
        locale: { ...UzbekLatin, firstDayOfWeek: 1 },
        altInput: true,
        allowInput: true,
        disableMobile: true,
        altInputClass: cx(control, 'cursor-pointer pr-11'),
        defaultDate: strRef.current || undefined,
        minDate: min ? String(min) : undefined,
        maxDate: max ? String(max) : undefined,
        onChange: (_d, dateStr) => onChangeRef.current?.({ target: { value: dateStr }, currentTarget: { value: dateStr } } as React.ChangeEvent<HTMLInputElement>),
      };
      const byType: Record<PickerType, Partial<Options>> = {
        date: { dateFormat: 'Y-m-d', altFormat: 'd.m.Y' },
        month: { plugins: [monthSelect({ shorthand: false, dateFormat: 'Y-m', altFormat: 'F Y' })] },
        time: { enableTime: true, noCalendar: true, time_24hr: true, dateFormat: 'H:i', altFormat: 'H:i' },
        'datetime-local': { enableTime: true, time_24hr: true, dateFormat: 'Y-m-d\\TH:i', altFormat: 'd.m.Y H:i' },
      };
      fp.current = flatpickr(ref.current, { ...base, ...byType[type] });
      const alt = fp.current.altInput;
      // monthSelect plagini asl inputni yashirmaydi — o'zimiz yashiramiz
      if (alt) ref.current.style.display = 'none';
      if (alt) {
        if (ariaLabel) alt.setAttribute('aria-label', ariaLabel);
        if (placeholder) alt.placeholder = placeholder;
        alt.disabled = !!disabled;
      }
    })();
    return () => {
      dead = true;
      fp.current?.destroy();
      fp.current = null;
    };
    // faqat turi/chegaralari o'zgarsa qayta yaratiladi
  }, [type, min, max]);

  useEffect(() => {
    const f = fp.current;
    if (f && f.input.value !== str) f.setDate(str || [], false);
  }, [str]);
  useEffect(() => {
    if (fp.current?.altInput) fp.current.altInput.disabled = !!disabled;
  }, [disabled]);

  const Icon = type === 'time' ? Clock : CalendarDays;
  return (
    <span className={cx('relative block', className)}>
      {/* flatpickr yuklanguncha shu input ko'rinadi (layout sakramaydi) */}
      <input ref={ref} id={id} name={name} readOnly defaultValue={initial} aria-label={ariaLabel} disabled={disabled} className={cx(control, 'pr-11')} />
      <Icon aria-hidden className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-ink-muted" />
    </span>
  );
}

// ---------- Ochiladigan ro'yxat ----------
type Opt = { value: string; label: string; disabled?: boolean };

const textOf = (n: React.ReactNode): string =>
  typeof n === 'string' || typeof n === 'number'
    ? String(n)
    : Array.isArray(n)
      ? n.map(textOf).join('')
      : isValidElement<{ children?: React.ReactNode }>(n)
        ? textOf(n.props.children)
        : '';

function collect(children: React.ReactNode, out: Opt[] = []): Opt[] {
  Children.forEach(children, (c) => {
    if (!isValidElement<{ value?: unknown; disabled?: boolean; children?: React.ReactNode }>(c)) return;
    if (c.type === 'option') {
      const label = textOf(c.props.children);
      out.push({ value: c.props.value === undefined ? label : String(c.props.value), label, disabled: c.props.disabled });
    } else collect(c.props.children, out);
  });
  return out;
}

const SEARCH_FROM = 8;

export function ListSelect({ value, onChange, disabled, className, children, id, 'aria-label': ariaLabel }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const opts = useMemo(() => collect(children), [children]);
  const current = String(value ?? '');
  const selected = opts.find((o) => o.value === current);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; width: number; maxH: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const shown = query ? opts.filter((o) => o.label.toLowerCase().includes(query.toLowerCase())) : opts;

  const place = () => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom - 8;
    const up = below < 240 && r.top > below;
    setPos({
      left: r.left,
      width: Math.max(r.width, 200),
      maxH: Math.min(320, (up ? r.top : below) - 8),
      ...(up ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }),
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    place();
    setActive(Math.max(0, shown.findIndex((o) => o.value === current)));
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!btn.current?.contains(t) && !pop.current?.contains(t)) setOpen(false);
    };
    const onScroll = (e: Event) => {
      if (!pop.current?.contains(e.target as Node)) place();
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', place);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', place);
    };
  }, [open]);

  useEffect(() => {
    list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const close = () => {
    setOpen(false);
    setQuery('');
    btn.current?.focus();
  };
  const choose = (o: Opt) => {
    if (o.disabled) return;
    onChange?.({ target: { value: o.value }, currentTarget: { value: o.value } } as React.ChangeEvent<HTMLSelectElement>);
    close();
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return setOpen(true);
      const d = e.key === 'ArrowDown' ? 1 : -1;
      setActive((a) => Math.min(shown.length - 1, Math.max(0, a + d)));
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      if (shown[active]) choose(shown[active]);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation(); // modal yopilmasin
      close();
    } else if (e.key === 'Tab') setOpen(false);
  };

  return (
    <span className={cx('relative block', className)}>
      <button
        ref={btn}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        onKeyDown={onKey}
        className={cx(control, 'flex cursor-pointer items-center pr-10 text-left', open && 'ring-2 ring-brand-500')}
      >
        <span className={cx('truncate', !selected?.value && 'text-ink-muted')}>{selected?.label ?? uz.common.choose}</span>
      </button>
      <ChevronDown
        aria-hidden
        className={cx('pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-muted transition-transform', open && 'rotate-180')}
      />
      {open &&
        pos &&
        createPortal(
          <div
            ref={pop}
            data-popover
            onKeyDown={onKey}
            style={{ left: pos.left, top: pos.top, bottom: pos.bottom, width: pos.width }}
            className="fixed z-[70] overflow-hidden rounded-xl bg-white shadow-[0_18px_50px_-16px_rgba(15,26,10,0.35)] ring-1 ring-sand-200"
          >
            {opts.length >= SEARCH_FROM && (
              <div className="border-b border-sand-100 p-2">
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActive(0);
                  }}
                  placeholder={uz.common.search}
                  aria-label={uz.common.search}
                  className="h-9 w-full rounded-lg bg-sand-50 px-3 text-sm outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            )}
            <ul ref={list} role="listbox" tabIndex={-1} aria-label={ariaLabel} className="scrollbar-thin overflow-y-auto p-1" style={{ maxHeight: pos.maxH }}>
              {shown.length === 0 && <li className="px-3 py-2 text-sm text-ink-muted">{uz.common.nothingFound}</li>}
              {shown.map((o, i) => (
                <li
                  key={o.value + i}
                  data-i={i}
                  role="option"
                  aria-selected={o.value === current}
                  aria-disabled={o.disabled}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(o)}
                  className={cx(
                    'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm',
                    i === active && 'bg-sand-100',
                    o.value === current && 'font-semibold text-brand-800',
                    o.disabled && 'cursor-not-allowed opacity-50',
                  )}
                >
                  <span className="truncate">{o.label}</span>
                  {o.value === current && <Check className="size-4 shrink-0 text-brand-600" aria-hidden />}
                </li>
              ))}
            </ul>
          </div>,
          document.body,
        )}
    </span>
  );
}
