'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { uz, type Role } from '@edex/shared';
import { homeFor, useAuth } from '@/lib/auth';
import { toast } from './feedback';
import { hrefFor, useNotifications } from './notifications-page';
import {
  Activity,
  Banknote,
  Bell,
  BookOpen,
  CalendarDays,
  CalendarOff,
  ChartColumn,
  ClipboardCheck,
  Circle,
  CircleAlert,
  DoorOpen,
  Gem,
  GraduationCap,
  HandHelping,
  HandCoins,
  History,
  LayoutDashboard,
  Library,
  ListChecks,
  ListTree,
  ListOrdered,
  LogOut,
  Menu,
  X,
  MessageCircle,
  ReceiptText,
  ScanFace,
  ShoppingBag,
  Sparkles,
  Store,
  UserRound,
  Users,
  UsersRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Button, cx, Logo, Spinner } from './ui';

export type NavItem = { href: string; label: string; section?: string };

/** Menyu ikonkalari (href oxiri bo'yicha) — barcha rollarda bir xil */
const ICONS: Record<string, LucideIcon> = {
  admin: LayoutDashboard,
  teacher: LayoutDashboard,
  student: UserRound,
  students: Users,
  teachers: GraduationCap,
  assistants: HandHelping,
  courses: BookOpen,
  groups: UsersRound,
  rooms: DoorOpen,
  schedule: CalendarDays,
  holidays: CalendarOff,
  'plan-monitor': ListTree,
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
};
const iconFor = (href: string) => ICONS[href.split('/').filter(Boolean).pop() ?? ''] ?? Circle;

/** Rol bo'yicha himoyalangan layout: sidebar (desktop) + menyu (mobil). */
export function RoleShell({ role, nav, children }: { role: Role; nav: NavItem[]; children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const notif = useNotifications(!!user && user.role === role);
  const unread = user ? (notif.data?.unread ?? 0) : 0;
  // rolga xos shrift (admin — Fredoka, globals.css)
  useEffect(() => {
    document.documentElement.dataset.role = role;
    return () => {
      delete document.documentElement.dataset.role;
    };
  }, [role]);
  // yangi bildirishnoma kelsa tepada ko'rsatiladi (birinchi yuklashdagilar emas)
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    const items = notif.data?.items;
    if (!items || !user) return;
    if (seen.current) {
      for (const n of items.filter((x) => !x.readAt && !seen.current!.has(x.id)).slice(0, 3))
        toast.notice(n.title, n.body, () => router.push(hrefFor(user.role, n.data)));
    }
    seen.current = new Set(items.map((x) => x.id));
  }, [notif.data, user, router]);

  // mobil menyu: sahifa almashsa yopiladi; ochiqda orqa sahifa aylanmaydi, Esc yopadi
  useEffect(() => setOpen(false), [pathname]);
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

  const isActive = (href: string) => (href === nav[0].href ? pathname === href : pathname.startsWith(href));

  return (
    <div className="min-h-dvh md:flex">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-sand-200 bg-white px-4 py-3 md:hidden">
        <div className="flex items-center gap-2 font-semibold tracking-tight">
          <Logo className="size-7" /> {uz.appName}
        </div>
        <button
          type="button"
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
      </header>

      {/* mobil: qoraytirilgan fon — bosilsa yopiladi */}
      <div
        aria-hidden
        onClick={() => setOpen(false)}
        className={cx('fixed inset-0 z-40 bg-ink/40 backdrop-blur-[2px] transition-opacity duration-300 md:hidden', open ? 'opacity-100' : 'pointer-events-none opacity-0')}
      />

      <aside
        id="side-nav"
        className={cx(
          // mobil — chapdan siljib chiqadigan panel (yopiqda ko'rinmas va Tab bilan ham kirilmaydi); desktop — doimiy sidebar
          'fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-white shadow-2xl transition-[transform,visibility] duration-300 ease-out',
          open ? 'visible translate-x-0' : 'invisible -translate-x-full',
          'md:visible md:sticky md:top-0 md:z-auto md:h-dvh md:max-w-none md:shrink-0 md:translate-x-0 md:border-r md:border-sand-200 md:shadow-none md:transition-none',
        )}
      >
        <div className="flex items-center justify-between gap-2.5 px-5 py-4 text-lg font-semibold tracking-tight md:py-5">
          <span className="flex items-center gap-2.5">
            <Logo className="size-8" /> {uz.appName}
          </span>
          <button type="button" onClick={() => setOpen(false)} aria-label={uz.common.close} className="grid size-9 place-items-center rounded-xl text-ink-muted hover:bg-sand-100 md:hidden">
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <nav className="scrollbar-thin min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain p-3">
          <Link
            href={`/${role.toLowerCase()}/notifications`}
            onClick={() => setOpen(false)}
            className={cx(
              'flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-colors',
              pathname.endsWith('/notifications') ? 'bg-brand-50 font-semibold text-brand-800' : 'text-ink-muted hover:bg-sand-100 hover:text-ink',
            )}
          >
            <span className="flex items-center gap-3">
              <Bell className="size-4.5" aria-hidden />
              {uz.notify.title}
            </span>
            {unread > 0 && <span className="rounded-full bg-brand-600 px-2 py-0.5 text-xs font-bold text-white">{unread}</span>}
          </Link>
          {nav.map((item, i) => {
            const Icon = iconFor(item.href);
            return (
              <div key={item.href}>
                {item.section && item.section !== nav[i - 1]?.section && (
                  <div className="px-3 pt-4 pb-1 text-[11px] font-semibold tracking-wide text-sand-500 uppercase">{item.section}</div>
                )}
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={cx(
                    'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                    isActive(item.href) ? 'bg-brand-50 font-semibold text-brand-800' : 'text-ink-muted hover:bg-sand-100 hover:text-ink',
                  )}
                >
                  <Icon className="size-4.5 shrink-0" aria-hidden />
                  {item.label}
                </Link>
              </div>
            );
          })}
        </nav>
        <div className="border-t border-sand-200 p-3">
          <div className="px-3 pb-2 text-sm">
            <div className="font-medium">
              {user.firstName} {user.lastName}
            </div>
            <div className="text-xs text-sand-500">{uz.roles[user.role]}</div>
          </div>
          <Button variant="ghost" className="w-full justify-start" onClick={logout}>
            <LogOut className="size-4.5" aria-hidden />
            {uz.common.logout}
          </Button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
    </div>
  );
}
