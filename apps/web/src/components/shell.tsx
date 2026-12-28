'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { uz, type AdminPosition, type AuthUser, type Role } from '@edex/shared';
import { homeFor, useAuth } from '@/lib/auth';
import { toast } from './feedback';
import { hrefFor, useNotifications } from './notifications-page';
import { Tour } from './tour';
import {
  Activity,
  Banknote,
  Bell,
  BookOpen,
  CalendarDays,
  CalendarOff,
  ChevronRight,
  ChartColumn,
  ChartNoAxesCombined,
  ClipboardCheck,
  ClipboardList,
  FilePenLine,
  Funnel,
  Gauge,
  KeyRound,
  Compass,
  Circle,
  CircleAlert,
  DoorOpen,
  Gem,
  GraduationCap,
  HandHelping,
  HeartPulse,
  HandCoins,
  History,
  LayoutDashboard,
  Library,
  ListChecks,
  ListTree,
  ListOrdered,
  MapPin,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  Search,
  MessageCircle,
  ReceiptText,
  ScanFace,
  Settings,
  ShoppingBag,
  Sparkles,
  SquareCheckBig,
  Store,
  UserCog,
  UserRound,
  Users,
  UsersRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { cx, Logo, Spinner } from './ui';

// faqat admin ochganda yuklanadi
const GlobalSearch = dynamic(() => import('./global-search'), { ssr: false });

/** section — bir bo'limdagi ketma-ket sahifalar bitta tugma ostida (desktop — yon panel, mobil — ochiladigan ro'yxat) */
export type NavItem = { href: string; label: string; section?: string };

/** Menyu ikonkalari (href oxiri bo'yicha) — barcha rollarda bir xil */
const ICONS: Record<string, LucideIcon> = {
  admin: LayoutDashboard,
  teacher: LayoutDashboard,
  student: LayoutDashboard,
  students: Users,
  leads: Funnel,
  retention: HeartPulse,
  reports: ChartNoAxesCombined,
  tasks: SquareCheckBig,
  teachers: GraduationCap,
  assistants: HandHelping,
  courses: BookOpen,
  groups: UsersRound,
  rooms: DoorOpen,
  schedule: CalendarDays,
  holidays: CalendarOff,
  'plan-monitor': ListTree,
  discipline: ClipboardList,
  'grade-log': FilePenLine,
  staff: UserCog,
  passwords: KeyRound,
  checkins: MapPin,
  foundation: Compass,
  chat: MessageCircle,
  finance: ChartColumn,
  payments: Banknote,
  charges: ReceiptText,
  debtors: CircleAlert,
  expenses: Wallet,
  salaries: HandCoins,
  'coin-rules': ListChecks,
  'coin-history': History,
  shop: Store,
  'shop-orders': ShoppingBag,
  face: ScanFace,
  'face-events': Activity,
  salary: HandCoins,
  profile: UserRound,
  coins: Gem,
  notifications: Bell,
  exams: ClipboardCheck,
  'exam-limits': ListOrdered,
  bank: Library,
  'ai-costs': Sparkles,
  'ai-limits': Gauge,
  settings: Settings,
};
/** Bo'lim tugmasi: `data-tour` nomi va ikonkasi */
const SECTIONS: Record<string, { id: string; icon: LucideIcon }> = {
  [uz.nav.sections.teachers]: { id: 's-teachers', icon: GraduationCap },
  [uz.nav.sections.study]: { id: 's-study', icon: BookOpen },
  [uz.nav.sections.exams]: { id: 's-exams', icon: ClipboardCheck },
  [uz.nav.sections.finance]: { id: 's-finance', icon: Wallet },
  [uz.nav.sections.coins]: { id: 's-coins', icon: Gem },
  [uz.nav.sections.reports]: { id: 's-reports', icon: ChartNoAxesCombined },
  [uz.nav.sections.settings]: { id: 's-settings', icon: Settings },
};
/** Ketma-ket bir bo'lim sahifalari — bitta guruh; bo'limda faqat bitta sahifa ochiq bo'lsa, u oddiy havola bo'ladi */
function groupNav(nav: NavItem[]) {
  const out: { section?: string; items: NavItem[] }[] = [];
  for (const item of nav) {
    const last = out.at(-1);
    if (item.section && last?.section === item.section) last.items.push(item);
    else out.push({ section: item.section, items: [item] });
  }
  return out;
}

/** Adminda lavozimi, boshqalarda roli */
const positionLabel = (u: AuthUser) => uz.staff.positions[u.adminProfile?.position as AdminPosition] ?? uz.roles[u.role];

export const iconFor = (href: string) => ICONS[href.split('/').filter(Boolean).pop() ?? ''] ?? Circle;

/** Rol bo'yicha himoyalangan layout: sidebar (desktop) + menyu (mobil). */
export function RoleShell({ role, nav, children }: { role: Role; nav: NavItem[]; children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // desktop: keng yoki tor (faqat ikonkalar) sidebar, tanlov brauzerda saqlanadi
  const [mini, setMini] = useState(false);
  useEffect(() => setMini(localStorage.getItem('sidebar-mini') === '1'), []);
  const toggleMini = () =>
    setMini((v) => {
      localStorage.setItem('sidebar-mini', v ? '0' : '1');
      return !v;
    });
  // ochiq bo'lim: desktop — yon panel, mobil — ro'yxat ichida
  const [section, setSection] = useState<string | null>(null);
  const aside = useRef<HTMLElement>(null);
  const canSearch = role === 'ADMIN';
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    if (!canSearch) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'k') return;
      e.preventDefault();
      // to'ldirilayotgan forma ustidan ochilmaydi
      if (!document.querySelector('[role=dialog]')) setSearching(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canSearch]);
  const openSearch = () => {
    setOpen(false);
    setSearching(true);
  };
  const notif = useNotifications(!!user && user.role === role);
  const unread = user ? (notif.data?.unread ?? 0) : 0;
  // rolga xos shrift (admin — Barlow, globals.css)
  useEffect(() => {
    document.documentElement.dataset.role = role;
    return () => {
      delete document.documentElement.dataset.role;
    };
  }, [role]);
  // yangi bildirishnoma kelsa tepada ko'rsatiladi (birinchi yuklashdagilar emas)
  const seen = useRef<string | null>(null);
  useEffect(() => {
    const items = notif.data?.items;
    if (!items || !user) return;
    // test paytida (menyu qulflangan, use-exam-lock.ts) chiqmaydi: bosilsa testdan chiqarib yuborardi
    if (seen.current !== null && !document.getElementById('side-nav')?.inert) {
      for (const n of items.filter((x) => !x.readAt && x.createdAt > seen.current!).slice(0, 3))
        toast.notice(n.title, n.body, () => router.push(hrefFor(user, n.data)));
    }
    seen.current = items[0]?.createdAt ?? '';
  }, [notif.data, user, router]);

  // mobil menyu: sahifa almashsa yopiladi; ochiqda orqa sahifa aylanmaydi, Esc yopadi
  useEffect(() => {
    setOpen(false);
    setSection(null);
  }, [pathname]);
  useEffect(() => {
    if (!section) return;
    // klaviatura panel ichidan davom etsin (mobilda panel ko'rinmaydi, fokus o'zgarmaydi)
    aside.current?.querySelector<HTMLElement>('.nav-flyout a')?.focus();
    const onDown = (e: PointerEvent) => !aside.current?.contains(e.target as Node) && setSection(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setSection(null);
      aside.current?.querySelector<HTMLElement>('nav [aria-expanded=true]')?.focus();
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [section]);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login');
    else if (user.role !== role) router.replace(homeFor(user.role));
  }, [user, loading, role, router]);

  // Yuklanayotganda ham bir xil karkas — sahifa kichikdan kengga sakramaydi
  if (loading || !user || user.role !== role)
    return (
      <div className="min-h-dvh md:flex">
        <aside className="hidden border-r border-sand-200 bg-white md:block md:h-dvh md:w-72 md:shrink-0" />
        <main className="min-w-0 flex-1">
          <Spinner full />
        </main>
      </div>
    );

  const isActive = (href: string) => pathname === href || (href !== nav[0].href && pathname.startsWith(`${href}/`));
  const groups = groupNav(nav);
  const opened = groups.find((g) => g.section && g.section === section);
  const rowClass = (on: boolean) =>
    cx('flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors', on ? 'bg-brand-50 font-semibold text-brand-800' : 'text-ink-muted hover:bg-sand-100 hover:text-ink');
  const link = (item: NavItem, top: boolean) => {
    const Icon = iconFor(item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        data-tour={top ? (item.href.split('/')[2] ?? 'home') : undefined}
        aria-current={isActive(item.href) ? 'page' : undefined}
        onClick={() => {
          setOpen(false);
          setSection(null);
        }}
        title={top && mini ? item.label : undefined}
        className={cx(rowClass(isActive(item.href)), top && mini && 'md:justify-center')}
      >
        <Icon className="size-4.5 shrink-0" aria-hidden />
        <span className={cx(top && mini && 'md:sr-only')}>{item.label}</span>
      </Link>
    );
  };

  return (
    <div className="min-h-dvh md:flex">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-sand-200 bg-white px-4 py-3 md:hidden">
        <div className="flex items-center gap-2 font-semibold tracking-tight">
          <Logo className="size-7" /> {uz.appName}
        </div>
        <div className="flex items-center gap-2">
          {canSearch && (
            <button type="button" onClick={openSearch} aria-label={uz.search.open} className="grid size-10 place-items-center rounded-xl text-ink ring-1 ring-sand-200 transition-colors hover:bg-sand-100">
              <Search className="size-5" aria-hidden />
            </button>
          )}
          <button
            type="button"
            data-tour="menu"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-controls="side-nav"
            aria-label={open ? uz.common.close : uz.common.menu}
            className="relative grid size-10 place-items-center rounded-xl text-ink ring-1 ring-sand-200 transition-colors hover:bg-sand-100"
          >
            <Menu className={cx('absolute size-5 transition-all duration-300', open ? 'rotate-90 scale-50 opacity-0' : 'opacity-100')} aria-hidden />
            <X className={cx('absolute size-5 transition-all duration-300', open ? 'opacity-100' : '-rotate-90 scale-50 opacity-0')} aria-hidden />
            {unread > 0 && !open && <span className="absolute -top-1 -right-1 grid min-w-4.5 place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">{unread}</span>}
          </button>
        </div>
      </header>

      {/* mobil: qoraytirilgan fon — bosilsa yopiladi */}
      <div
        aria-hidden
        onClick={() => setOpen(false)}
        className={cx('fixed inset-0 z-40 bg-ink/40 backdrop-blur-[2px] transition-opacity duration-300 md:hidden', open ? 'opacity-100' : 'pointer-events-none opacity-0')}
      />

      <aside
        ref={aside}
        id="side-nav"
        className={cx(
          // mobil — chapdan siljib chiqadigan panel (yopiqda ko'rinmas va Tab bilan ham kirilmaydi); desktop — doimiy sidebar
          'fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-white shadow-2xl transition-[transform,visibility] duration-300 ease-out',
          mini && 'md:w-[76px]',
          open ? 'visible translate-x-0' : 'invisible -translate-x-full',
          'md:visible md:sticky md:top-0 md:z-30 md:h-dvh md:max-w-none md:shrink-0 md:translate-x-0 md:border-r md:border-sand-200 md:shadow-none md:transition-none',
        )}
      >
        <div className={cx('flex items-center justify-between gap-2.5 px-5 py-4 text-lg font-semibold tracking-tight md:py-5', mini && 'md:flex-col md:px-3')}>
          <span className="flex items-center gap-2.5">
            <Logo className="size-8 shrink-0" /> <span className={cx(mini && 'md:hidden')}>{uz.appName}</span>
          </span>
          <button type="button" onClick={() => setOpen(false)} aria-label={uz.common.close} className="grid size-9 place-items-center rounded-xl text-ink-muted hover:bg-sand-100 md:hidden">
            <X className="size-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={toggleMini}
            aria-label={mini ? uz.common.expandMenu : uz.common.collapseMenu}
            title={mini ? uz.common.expandMenu : uz.common.collapseMenu}
            className="hidden size-9 place-items-center rounded-xl text-ink-muted hover:bg-sand-100 hover:text-ink md:grid"
          >
            {mini ? <PanelLeftOpen className="size-5" aria-hidden /> : <PanelLeftClose className="size-5" aria-hidden />}
          </button>
        </div>
        {canSearch && (
          <div className="px-3 pb-1">
            <button
              type="button"
              data-tour="search"
              onClick={openSearch}
              title={mini ? uz.search.open : undefined}
              className={cx('flex min-h-10 w-full items-center gap-3 rounded-xl bg-sand-50 px-3 text-sm text-ink-muted ring-1 ring-sand-200 transition-colors hover:bg-white hover:text-ink', mini && 'md:justify-center')}
            >
              <Search className="size-4.5 shrink-0" aria-hidden />
              <span className={cx('flex-1 text-left', mini && 'md:sr-only')}>{uz.search.open}</span>
              <kbd className={cx('font-sans text-xs text-sand-500 max-md:hidden', mini && 'md:hidden')}>{/Mac/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</kbd>
            </button>
          </div>
        )}
        <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain p-3">
          <Link
            href={`/${role.toLowerCase()}/notifications`}
            data-tour="notifications"
            onClick={() => setOpen(false)}
            title={mini ? uz.notify.title : undefined}
            className={cx(
              'relative flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-colors',
              mini && 'md:justify-center',
              pathname.endsWith('/notifications') ? 'bg-brand-50 font-semibold text-brand-800' : 'text-ink-muted hover:bg-sand-100 hover:text-ink',
            )}
          >
            <span className="flex items-center gap-3">
              <Bell className="size-4.5 shrink-0" aria-hidden />
              <span className={cx(mini && 'md:sr-only')}>{uz.notify.title}</span>
            </span>
            {unread > 0 && (
              <span className={cx('rounded-full bg-brand-600 px-2 py-0.5 text-xs font-bold text-white', mini && 'md:absolute md:top-0.5 md:right-1 md:px-1.5 md:text-[10px]')}>
                {unread}
              </span>
            )}
          </Link>
          {groups.map(({ section: name, items }) => {
            if (!name || items.length === 1) return link(items[0], true);
            const { id, icon: Icon } = SECTIONS[name];
            const on = section === name;
            const current = items.some((x) => isActive(x.href));
            return (
              <div key={name}>
                <button
                  type="button"
                  data-tour={id}
                  aria-expanded={on}
                  title={mini ? name : undefined}
                  onClick={() => setSection(on ? null : name)}
                  className={cx(rowClass(current), on && !current && 'bg-sand-100 text-ink', mini && 'md:justify-center')}
                >
                  <Icon className="size-4.5 shrink-0" aria-hidden />
                  <span className={cx('flex-1', mini && 'md:sr-only')}>{name}</span>
                  <ChevronRight className={cx('size-4 shrink-0 opacity-60 transition-transform', on && 'max-md:rotate-90', mini && 'md:hidden')} aria-hidden />
                </button>
                {on && <div className="mt-0.5 ml-5 space-y-0.5 border-l border-sand-200 pl-2 md:hidden">{items.map((x) => link(x, false))}</div>}
              </div>
            );
          })}
        </nav>
        <div className={cx('flex items-center gap-3 border-t border-sand-200 px-4 py-3', mini && 'md:flex-col md:px-2')}>
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-sm font-semibold text-brand-700" title={mini ? `${user.firstName} ${user.lastName}` : undefined}>
            {(user.firstName[0] ?? '') + (user.lastName[0] ?? '')}
          </span>
          <div className={cx('min-w-0 flex-1 text-sm', mini && 'md:hidden')}>
            <div className="truncate font-medium">
              {user.firstName} {user.lastName}
            </div>
            <div className="text-xs text-sand-500">{positionLabel(user)}</div>
          </div>
          <button
            type="button"
            data-tour="logout"
            onClick={logout}
            aria-label={uz.common.logout}
            title={uz.common.logout}
            className="grid size-9 shrink-0 place-items-center rounded-xl text-ink-muted transition-colors hover:bg-alert-50 hover:text-alert-600"
          >
            <LogOut className="size-4.5" aria-hidden />
          </button>
        </div>
        {opened && (
          <div
            role="group"
            aria-label={opened.section}
            className="nav-flyout absolute inset-y-0 left-full w-64 overflow-y-auto border-r border-sand-200 bg-white p-3 shadow-xl max-md:hidden"
          >
            <div className="px-3 pt-2.5 pb-4 text-lg font-semibold tracking-tight">{opened.section}</div>
            <div className="space-y-0.5">{opened.items.map((x) => link(x, false))}</div>
          </div>
        )}
      </aside>

      <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
      <Tour id={role} onMenu={setOpen} />
      {searching && <GlobalSearch nav={nav} onClose={() => setSearching(false)} />}
    </div>
  );
}
