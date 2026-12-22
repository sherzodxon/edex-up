'use client';

import { IdCard, Printer } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { todayTashkent, uz, type Paginated, type TeacherRow } from '@edex/shared';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { confirmDialog, toast } from './feedback';
import { Button, Modal, SelectRow } from './ui';

type Person = { id: string; name: string; login: string };
type Issued = { id: string; login: string | null; password: string };
type Card = Person & { password: string };

const t = uz.admin;

/** Kira oladigan (faol) ustozlar yoki yordamchilar */
export async function activeTeachers(assistant: '0' | '1'): Promise<Person[]> {
  const { items } = await api.get<Paginated<TeacherRow>>(`/admin/teachers?pageSize=500&assistant=${assistant}`);
  return items.filter((x) => x.isActive).map((x) => ({ id: x.id, name: fullName(x), login: x.username ?? '' }));
}

/** «Login varaqasi»: tanlanganlarga yangi parol berib, qirqib tarqatiladigan varaqani PDF / printerga chiqaradi. */
export function LoginSheetButton({ title, people }: { title: string; people: () => Promise<Person[]> }) {
  const [list, setList] = useState<Person[] | null>(null);
  const [busy, setBusy] = useState(false);
  const open = async () => {
    setBusy(true);
    try {
      setList(await people());
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button variant="secondary" onClick={open} disabled={busy}>
        <IdCard className="size-4" aria-hidden />
        {t.sheetButton}
      </Button>
      {list && <SheetModal title={title} people={list} onClose={() => setList(null)} />}
    </>
  );
}

function SheetModal({ title, people, onClose }: { title: string; people: Person[]; onClose: () => void }) {
  // hech kim oldindan tanlanmaydi: tanlangan odamning eski paroli ishlamay qoladi
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [cards, setCards] = useState<Card[] | null>(null);
  const [busy, setBusy] = useState(false);
  const all = picked.size === people.length;

  async function issue() {
    if (!(await confirmDialog({ title: uz.common.confirmTitle, message: t.sheetConfirm(picked.size), confirmLabel: uz.common.yes }))) return;
    setBusy(true);
    const chosen = people.filter((p) => picked.has(p.id));
    const done: Card[] = [];
    try {
      // server bir so'rovda 100 tagacha qabul qiladi
      for (let i = 0; i < chosen.length; i += 100) {
        const part = chosen.slice(i, i + 100);
        const issued = new Map((await api.post<Issued[]>('/admin/users/reset-passwords', { userIds: part.map((p) => p.id) })).map((x) => [x.id, x.password]));
        done.push(...part.map((p) => ({ ...p, password: issued.get(p.id)! })));
      }
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
    // keyingi qism xato bo'lsa ham, berilgan parollar yo'qolmasin
    if (done.length) setCards(done);
  }

  function print() {
    const old = document.title;
    // brauzer PDF nomini sahifa sarlavhasidan oladi
    document.title = `${t.sheetTitle(title)} ${todayTashkent()}`.replace(/[:/\\]/g, '');
    window.addEventListener('afterprint', () => (document.title = old), { once: true });
    window.print();
  }

  async function close() {
    if (busy) return;
    if (cards && !(await confirmDialog({ title: uz.common.confirmTitle, message: t.sheetClose, confirmLabel: t.sheetCloseYes, tone: 'danger' }))) return;
    onClose();
  }

  return (
    <Modal title={t.sheetTitle(title)} onClose={close}>
      <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{cards ? t.sheetReady : t.sheetHint}</p>
      {cards ? (
        <>
          <ul className="divide-y divide-sand-100 text-sm">
            {cards.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{c.name}</span>
                  <span className="block font-mono text-xs text-sand-500">{c.login}</span>
                </span>
                <span className="font-mono text-base tracking-wide select-all">{c.password}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-ink-muted">{t.sheetPrintHint}</p>
          <PrintSheet title={title} cards={cards} />
        </>
      ) : (
        <div className="space-y-1.5">
          <Button size="sm" variant="ghost" onClick={() => setPicked(all ? new Set() : new Set(people.map((p) => p.id)))}>
            {all ? t.sheetNone : t.sheetAll}
          </Button>
          {people.map((p) => (
            <SelectRow
              key={p.id}
              selected={picked.has(p.id)}
              onToggle={() => {
                const next = new Set(picked);
                if (!next.delete(p.id)) next.add(p.id);
                setPicked(next);
              }}
              right={<span className="font-mono text-xs text-ink-muted">{p.login}</span>}
            >
              {p.name}
            </SelectRow>
          ))}
        </div>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={close} disabled={busy}>
          {cards ? uz.common.close : uz.common.cancel}
        </Button>
        {cards ? (
          <Button keepLabel onClick={print}>
            <Printer className="size-4" aria-hidden />
            {t.sheetPrint}
          </Button>
        ) : (
          <Button onClick={issue} disabled={busy || !picked.size}>
            {busy ? uz.common.loading : t.sheetIssue(picked.size)}
          </Button>
        )}
      </div>
    </Modal>
  );
}

/** Faqat chop etishda ko'rinadi (globals.css `#print-sheet`): A4, 2 ustun, qirqish chiziqli kartochkalar. */
function PrintSheet({ title, cards }: { title: string; cards: Card[] }) {
  return createPortal(
    <div id="print-sheet" className="text-black">
      <h1 className="mb-4 text-xl font-semibold">{title}</h1>
      <div className="grid grid-cols-2 gap-3">
        {cards.map((c) => (
          <div key={c.id} className="break-inside-avoid rounded-lg border border-dashed border-black/50 p-3 text-xs">
            <div className="flex justify-between gap-2 text-[10px]">
              <span className="font-semibold">EdEx Up</span>
              <span>{title}</span>
            </div>
            <div className="mt-1 mb-2 text-base font-semibold">{c.name}</div>
            <dl className="grid grid-cols-[3.5rem_1fr] gap-y-0.5">
              <dt>{t.sheetSite}</dt>
              <dd className="font-mono">{window.location.host}</dd>
              <dt>{t.loginLabel}</dt>
              <dd className="font-mono text-sm font-semibold">{c.login}</dd>
              <dt>{t.passwordTitle}</dt>
              <dd className="font-mono text-sm font-semibold">{c.password}</dd>
            </dl>
            <p className="mt-2 text-[10px]">{t.sheetKeep}</p>
          </div>
        ))}
      </div>
    </div>,
    document.body,
  );
}
