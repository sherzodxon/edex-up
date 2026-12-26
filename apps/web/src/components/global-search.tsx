'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Funnel, LoaderCircle, Search, UsersRound, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { formatPhone, uz, type SearchResults } from '@edex/shared';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { useDebounced } from '@/lib/use-debounced';
import { iconFor, type NavItem } from './shell';
import { studentStatusTone } from './student/form';
import { Badge, cx, EmptyState, ErrorText, PersonAvatar } from './ui';

const t = uz.search;
type Item = { key: string; section: string; href: string; icon: React.ReactNode; title: string; hint?: string; badge?: React.ReactNode };
const chip = 'grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700';

/** Umumiy qidiruv (admin, ⌘K): sahifalar shu yerda, qolgani serverdan. Klaviatura bilan to'liq boshqariladi. */
export default function GlobalSearch({ nav, onClose }: { nav: NavItem[]; onClose: () => void }) {
  const router = useRouter();
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const word = text.trim();
  const q = useDebounced(word, 150);
  const ready = q.length >= 2;
  const found = useQuery({
    queryKey: ['/admin/search', q],
    queryFn: () => api.get<SearchResults>(`/admin/search?q=${encodeURIComponent(q)}`),
    enabled: ready,
    placeholderData: keepPreviousData,
  });
  const d = word.length >= 2 ? found.data : undefined;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      before?.focus();
    };
  }, []);

  const pages = nav.filter((n) => n.label.toLowerCase().includes(word.toLowerCase()));
  const pageItems = (word ? pages : pages.slice(0, 6)).slice(0, 6).map((n): Item => {
    const Icon = iconFor(n.href);
    return { key: n.href, section: t.pages, href: n.href, icon: <span className={chip}><Icon className="size-4.5" aria-hidden /></span>, title: n.label, hint: n.section };
  });
  const items: Item[] = [
    ...(d?.students ?? []).map((s) => ({
      key: s.id,
      section: t.students,
      href: `/admin/students/${s.id}`,
      icon: <PersonAvatar name={fullName(s)} src={s.photoPath} size={36} />,
      title: fullName(s),
      hint: [formatPhone(s.phone), s.groups.join(', ')].filter(Boolean).join(' · '),
      badge: s.status && s.status !== 'ACTIVE' && <Badge tone={studentStatusTone[s.status]}>{uz.studentStatus[s.status]}</Badge>,
    })),
    ...(d?.groups ?? []).map((g) => ({
      key: g.id,
      section: t.groups,
      href: `/admin/groups/${g.id}`,
      icon: <span className={chip}><UsersRound className="size-4.5" aria-hidden /></span>,
      title: g.name,
      hint: [g.course, g.teacher].filter(Boolean).join(' · '),
      badge: !g.active && <Badge>{t.closed}</Badge>,
    })),
    ...(d?.teachers ?? []).map((x) => ({
      key: x.id,
      section: t.teachers,
      href: `/admin/${x.isAssistant ? 'assistants' : 'teachers'}?q=${encodeURIComponent(fullName(x))}`,
      icon: <PersonAvatar name={fullName(x)} src={x.photoPath} size={36} />,
      title: fullName(x),
      hint: x.isAssistant ? uz.nav.assistants : undefined,
    })),
    ...(d?.leads ?? []).map((l) => ({
      key: l.id,
      section: t.leads,
      href: `/admin/leads?open=${l.id}`,
      icon: <span className={chip}><Funnel className="size-4.5" aria-hidden /></span>,
      title: fullName(l).trim(),
      hint: formatPhone(l.phone),
    })),
    ...pageItems,
  ];
  const current = Math.min(active, items.length - 1);
  // yozuv o'zgargan, javob hali kelmagan: eski natija ustida Enter bosilib ketmasin
  const stale = word.length >= 2 && (word !== q || found.isPlaceholderData || found.isLoading);

  function go(item: Item) {
    onClose();
    const [path] = item.href.split('?');
    // o'sha sahifaning o'zi ochiq bo'lsa ?q= / ?open= qayta o'qilishi uchun to'liq yuklanadi
    if (item.href !== path && path === window.location.pathname) window.location.assign(item.href);
    else router.push(item.href);
  }
  function move(to: number) {
    setActive(to);
    list.current?.querySelector(`#gs-${to}`)?.scrollIntoView({ block: 'nearest' });
  }
  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown' && items.length) move((current + 1) % items.length);
    else if (e.key === 'ArrowUp' && items.length) move((current - 1 + items.length) % items.length);
    else if (e.key === 'Enter' && items[current] && !stale) go(items[current]);
    else if (e.key !== 'Tab') return;
    // Tab: fokus maydonda qoladi (natijalar strelka bilan tanlanadi)
    e.preventDefault();
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-ink/30 backdrop-blur-[2px] sm:px-4 sm:pt-[12vh]" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={t.title} onClick={(e) => e.stopPropagation()} className="flex max-h-dvh w-full flex-col overflow-hidden bg-white shadow-2xl max-sm:h-dvh sm:max-h-[70vh] sm:max-w-xl sm:rounded-3xl">
        <div className="flex items-center gap-3 border-b border-sand-200 px-4">
          {stale ? <LoaderCircle className="size-5 shrink-0 animate-spin text-brand-600" aria-hidden /> : <Search className="size-5 shrink-0 text-ink-muted" aria-hidden />}
          <input
            autoFocus
            role="combobox"
            aria-expanded
            aria-controls="gs-list"
            aria-activedescendant={items[current] ? `gs-${current}` : undefined}
            aria-label={t.placeholder}
            autoComplete="off"
            maxLength={80}
            value={text}
            placeholder={t.placeholder}
            onChange={(e) => {
              setText(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            className="min-h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-sand-500"
          />
          <button type="button" onClick={onClose} aria-label={uz.common.close} className="grid size-9 shrink-0 place-items-center rounded-xl text-ink-muted hover:bg-sand-100">
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
          <ErrorText>{found.error?.message}</ErrorText>
          {!items.length && !stale && !found.error && <EmptyState bare small icon={Search} text={t.empty} />}
          <ul ref={list} id="gs-list" role="listbox" aria-label={t.title}>
            {items.map((x, i) => (
              <li key={x.section + x.key} role="presentation">
                {x.section !== items[i - 1]?.section && <div className="px-3 pt-3 pb-1 text-[11px] font-semibold tracking-wide text-sand-500 uppercase">{x.section}</div>}
                <div
                  id={`gs-${i}`}
                  role="option"
                  aria-selected={i === current}
                  onMouseMove={() => i !== current && setActive(i)}
                  onClick={() => go(x)}
                  className={cx('flex min-h-13 cursor-pointer items-center gap-3 rounded-xl px-3 py-2', i === current && 'bg-brand-50')}
                >
                  {x.icon}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{x.title}</span>
                    {x.hint && <span className="block truncate text-xs text-ink-muted">{x.hint}</span>}
                  </span>
                  {x.badge}
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="border-t border-sand-100 px-4 py-2.5 text-xs text-ink-muted">
          {word ? (
            <span className="flex gap-4 max-sm:hidden">
              <span>↑↓ {t.keys.move}</span>
              <span>Enter — {t.keys.enter}</span>
              <span>Esc — {t.keys.close}</span>
            </span>
          ) : (
            t.hint
          )}
        </div>
      </div>
    </div>
  );
}
