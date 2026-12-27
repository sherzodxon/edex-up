'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CheckCheck, ChevronLeft, Megaphone, MessageCircle, MessageSquarePlus, MessagesSquare, Phone, Send, Trash2 } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CHAT_PAGE, formatDateTimeTashkent, formatPhone, mergeMessages, splitLinks, uz, type ChatContacts, type ChatListItem, type ChatMessageRow, type ChatReceipt } from '@edex/shared';
import { textAttrs } from '@/lib/bidi';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fullName } from '@/lib/options';
import { AnnounceModal } from './announce-modal';
import { Badge, Button, Card, cx, DotsLoader, EmptyState, ErrorText, Input, Modal, PageHeader, Skeleton } from './ui';
import { ask, toast } from '@/components/feedback';

const t = uz.chat;
const POLL_MS = 5000;

/** Telegram kabi: bitta belgi — yuborildi, ikkita — o'qildi; guruhda nechta a'zo o'qigani (ustiga olib borilsa — kimlar). */
function Ticks({ r, group }: { r: ChatReceipt; group: boolean }) {
  const read = r.readCount > 0;
  const label = group ? t.readBy(r.readCount, r.total) : read ? t.read : t.sent;
  return (
    <span className="inline-flex items-center gap-0.5" title={group && r.readers.length ? `${t.readers}: ${r.readers.join(', ')}` : label} aria-label={label}>
      {read ? <CheckCheck className="size-3.5" aria-hidden /> : <Check className="size-3.5" aria-hidden />}
      {group && r.total > 0 && <span className="font-mono">{`${r.readCount}/${r.total}`}</span>}
    </span>
  );
}

/** Matn: havolalar bosiladi */
function Linked({ text }: { text: string }) {
  return splitLinks(text).map((p, i) =>
    p.href ? (
      <a key={i} href={p.href} target="_blank" rel="noreferrer noopener" className="break-all underline underline-offset-2">
        {p.text}
      </a>
    ) : (
      p.text
    ),
  );
}

/** Birinchi kelgan havola saqlanadi: har so'rovda token yangi, rasm qayta yuklanib miltillamasin */
function MessageImage({ path, onLoad }: { path: string; onLoad: () => void }) {
  const [src] = useState(`/api${path}`);
  return (
    <a href={src} target="_blank" rel="noreferrer noopener" className="mb-1.5 block">
      <img src={src} alt={t.photo} onLoad={onLoad} className="max-h-80 w-full rounded-xl object-contain" />
    </a>
  );
}

function Thread({ chat, onBack, admin, onAnnounce }: { chat: ChatListItem; onBack: () => void; admin: boolean; onAnnounce: () => void }) {
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const key = ['/chats', chat.id, 'messages'];
  const url = `/chats/${chat.id}/messages`;
  const msgs = useQuery({
    queryKey: key,
    queryFn: async () => {
      const latest = await api.get<ChatMessageRow[]>(url);
      return mergeMessages(qc.getQueryData<ChatMessageRow[]>(key) ?? [], latest);
    },
    refetchInterval: POLL_MS,
  });
  // yuqoriga aylantirilganda eski xabarlar yuklanadi, ko'rinib turgan joy siljimaydi
  const [ended, setEnded] = useState(false);
  const fromBottom = useRef<number | null>(null);
  const older = useMutation({
    mutationFn: (before: string) => api.get<ChatMessageRow[]>(`${url}?before=${encodeURIComponent(before)}`),
    onSuccess: (rows) => {
      if (rows.length < CHAT_PAGE) setEnded(true);
      if (box.current) fromBottom.current = box.current.scrollHeight - box.current.scrollTop;
      qc.setQueryData<ChatMessageRow[]>(key, (now = []) => [...rows, ...now]);
    },
  });
  const hasOlder = !ended && (msgs.data?.length ?? 0) >= CHAT_PAGE;
  // foydalanuvchi eski xabarlarni o'qiyotgan bo'lsa yangi xabar uni pastga tushirib yubormaydi
  const atEnd = useRef(true);
  const onScroll = () => {
    const el = box.current!;
    atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (el.scrollTop < 150 && hasOlder && !older.isPending) older.mutate(msgs.data![0].createdAt);
  };
  const send = useMutation({
    mutationFn: (body: string) => api.post(`/chats/${chat.id}/messages`, { text: body }),
    onSuccess: () => {
      setText('');
      atEnd.current = true;
      qc.invalidateQueries({ queryKey: ['/chats'] });
    },
  });
  const toEnd = () => {
    if (box.current && atEnd.current) box.current.scrollTop = box.current.scrollHeight;
  };
  useEffect(toEnd, [msgs.data?.at(-1)?.id]);
  useLayoutEffect(() => {
    if (box.current && fromBottom.current !== null) box.current.scrollTop = box.current.scrollHeight - fromBottom.current;
    fromBottom.current = null;
  }, [msgs.data]);
  const removeAnnouncement = (id: string) =>
    ask(t.confirmDeleteAnnouncement, () =>
      api
        .delete(`/chats/announcements/${id}`)
        .then(() => {
          qc.setQueryData<ChatMessageRow[]>(key, (now) => now?.filter((m) => m.announcementId !== id));
          return qc.invalidateQueries({ queryKey: ['/chats'] });
        })
        .catch(toast.error),
    );

  return (
    <Card className="flex h-[70dvh] flex-col p-0">
      <div className="flex items-center gap-3 border-b border-sand-200 px-4 py-3">
        <button type="button" className="text-sm text-brand-700 md:hidden" onClick={onBack}>
          <ChevronLeft className="inline size-4" aria-hidden /> {uz.common.back}
        </button>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{chat.title}</div>
          {chat.subtitle && <div className="text-xs text-ink-muted">{chat.subtitle}</div>}
        </div>
        {admin && chat.kind === 'GROUP' && (
          <Button size="sm" variant="secondary" onClick={onAnnounce}>
            <Megaphone className="size-3.5" aria-hidden />
            {t.announce}
          </Button>
        )}
        {chat.phone && (
          <a href={`tel:${chat.phone}`} title={formatPhone(chat.phone)}>
            <Button size="sm" variant="secondary">
              <Phone className="size-3.5" aria-hidden />
              {t.call}
            </Button>
          </a>
        )}
      </div>
      <div ref={box} onScroll={onScroll} className="flex-1 space-y-2 overflow-y-auto p-4">
        {hasOlder && (
          <div className="flex h-6 items-center justify-center text-ink-muted">{older.isPending && <DotsLoader />}</div>
        )}
        {msgs.isLoading && <Skeleton kind="chat" />}
        {msgs.data?.length === 0 && <EmptyState bare small icon={MessageCircle} text={t.empty} />}
        {msgs.data?.map((m) => (
          <div key={m.id} className={cx('flex', m.mine ? 'justify-end' : 'justify-start')}>
            <div className={cx('max-w-[80%] min-w-0 rounded-2xl px-3 py-2 text-sm', m.mine ? 'bg-brand-600 text-white' : 'bg-sand-100 text-ink', m.announcementId && !m.mine && 'ring-2 ring-brand-500')}>
              {m.announcementId && (
                <div className="mb-1 flex items-center gap-1.5 text-xs font-bold">
                  <Megaphone className="size-3.5" aria-hidden />
                  <span className="flex-1">{t.announcement}</span>
                  {admin && (
                    <button type="button" aria-label={t.deleteAnnouncement} title={t.deleteAnnouncement} onClick={() => removeAnnouncement(m.announcementId!)} className="-my-1 grid size-7 place-items-center rounded-lg opacity-80 hover:opacity-100">
                      <Trash2 className="size-3.5" aria-hidden />
                    </button>
                  )}
                </div>
              )}
              {!m.mine && chat.kind !== 'DIRECT' && <div className="text-xs font-semibold text-brand-700">{fullName(m.sender)}</div>}
              {m.imagePath && <MessageImage path={m.imagePath} onLoad={toEnd} />}
              {m.text && (
                <div className="whitespace-pre-wrap wrap-anywhere" {...textAttrs(m.text)}>
                  <Linked text={m.text} />
                </div>
              )}
              <div className={cx('mt-0.5 flex items-center justify-end gap-1 text-[10px]', m.mine ? 'text-white/75' : 'text-ink-muted')}>
                {formatDateTimeTashkent(m.createdAt)}
                {m.mine && m.receipt && <Ticks r={m.receipt} group={chat.kind !== 'DIRECT'} />}
              </div>
            </div>
          </div>
        ))}
      </div>
      <form
        className="flex gap-2 border-t border-sand-200 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) send.mutate(text.trim());
        }}
      >
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={t.placeholder} aria-label={t.placeholder} />
        <Button type="submit" disabled={send.isPending || !text.trim()} aria-label={t.send}>
          <Send className="size-4" aria-hidden />
          <span className="hidden sm:inline">{t.send}</span>
        </Button>
      </form>
      {send.error && <ErrorText>{send.error.message}</ErrorText>}
    </Card>
  );
}

function NewChat({ onOpen, onClose }: { onOpen: (id: string) => void; onClose: () => void }) {
  const c = useQuery({ queryKey: ['/chats/contacts'], queryFn: () => api.get<ChatContacts>('/chats/contacts') });
  const open = async (userId: string) => {
    try {
      const r = await api.post<{ id: string }>('/chats/direct', { userId });
      onOpen(r.id);
    } catch (e) {
      toast.error(e);
    }
  };
  const Section = ({ title, people }: { title: string; people: { id: string; firstName: string; lastName: string; role?: string }[] }) =>
    people.length ? (
      <div>
        <h3 className="mt-3 mb-1 text-xs font-semibold text-ink-muted uppercase">{title}</h3>
        <ul className="divide-y divide-sand-100">
          {people.map((p) => (
            <li key={p.id}>
              <button type="button" className="flex w-full items-center justify-between py-2 text-left text-sm hover:text-brand-700" onClick={() => open(p.id)}>
                {fullName(p)}
                {p.role && <span className="text-xs text-ink-muted">{uz.roles[p.role as 'ADMIN']}</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    ) : null;
  return (
    <Modal title={t.newChat} onClose={onClose}>
      {c.isLoading && <Skeleton kind="rows" />}
      {c.data && (
        <>
          <Section title={t.staff} people={c.data.staff} />
          <Section title={t.students} people={c.data.students} />
        </>
      )}
    </Modal>
  );
}

/** Barcha rollar uchun chat: ro'yxat + suhbat (5 soniyada yangilanadi). */
export function ChatPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const { user } = useAuth();
  const admin = user?.role === 'ADMIN';
  // bildirishnomadan: /chat?id=… — shu suhbat ochiladi
  const asked = useSearchParams().get('id');
  const [openId, setOpenId] = useState<string | null>(asked);
  useEffect(() => {
    if (asked) setOpenId(asked);
  }, [asked]);
  /** e'lon oynasi: oldindan tanlangan guruhlar */
  const [announcing, setAnnouncing] = useState<string[] | null>(null);
  const [creating, setCreating] = useState(false);
  const chats = useQuery({ queryKey: ['/chats'], queryFn: () => api.get<ChatListItem[]>('/chats'), refetchInterval: POLL_MS });
  const list = (chats.data ?? []).filter((c) => c.title.toLowerCase().includes(q.toLowerCase()));
  const unread = (chats.data ?? []).reduce((s, c) => s + c.unread, 0);
  const current = chats.data?.find((c) => c.id === openId) ?? null;

  return (
    <>
      <PageHeader title={t.title} actions={
          <>
            {admin && (
              <Button variant="secondary" onClick={() => setAnnouncing([])}>
                <Megaphone className="size-4" aria-hidden />
                {t.announce}
              </Button>
            )}
            <Button onClick={() => setCreating(true)}>
              <MessageSquarePlus className="size-4" aria-hidden />
              {t.newChat}
            </Button>
          </>
        }
      />
      <p className="-mt-2 mb-3 text-sm text-ink-muted">{t.unread(unread)}</p>
      <div className="grid gap-4 md:grid-cols-[320px_1fr]">
        <div className={cx('space-y-2', current && 'hidden md:block')}>
          <Input placeholder={t.search} value={q} onChange={(e) => setQ(e.target.value)} />
          <ErrorText>{chats.error?.message}</ErrorText>
          {chats.isLoading && <Skeleton kind="rows" />}
          {chats.data?.length === 0 && <p className="text-sm text-sand-500">{t.noChats}</p>}
          <ul className="space-y-1">
            {list.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(c.id)}
                  className={cx(
                    'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left ring-1 transition-colors',
                    openId === c.id ? 'bg-brand-50 ring-brand-500' : 'bg-white ring-sand-200 hover:bg-sand-100',
                  )}
                >
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 font-medium">
                      {c.title}
                      {c.kind === 'GROUP' && <Badge tone="brand">{t.groupChat}</Badge>}
                      {c.kind === 'COURSE' && <Badge tone="amber">{t.courseChat}</Badge>}
                    </span>
                    <span className="flex items-center gap-1 truncate text-xs text-ink-muted">
                      {c.lastMessage?.mine && c.kind === 'DIRECT' && (
                        <span className={c.lastMessage.read ? 'text-brand-600' : undefined}>
                          {c.lastMessage.read ? <CheckCheck className="size-3.5" aria-label={t.read} /> : <Check className="size-3.5" aria-label={t.sent} />}
                        </span>
                      )}
                      <span className="truncate">{c.lastMessage ? `${c.lastMessage.mine ? `${t.you}: ` : ''}${c.lastMessage.text}` : (c.subtitle ?? '')}</span>
                    </span>
                  </span>
                  {c.unread > 0 && <span className="rounded-full bg-brand-600 px-2 py-0.5 text-xs font-bold text-white">{c.unread}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
        {current ? (
          <Thread key={current.id} chat={current} onBack={() => setOpenId(null)} admin={admin} onAnnounce={() => setAnnouncing([current.groupId!])} />
        ) : (
          <Card className="hidden h-[70dvh] place-items-center md:grid">
            <EmptyState bare icon={MessagesSquare} text={t.empty} />
          </Card>
        )}
      </div>
      {announcing && <AnnounceModal initial={announcing} onClose={() => setAnnouncing(null)} />}
      {creating && (
        <NewChat
          onClose={() => setCreating(false)}
          onOpen={(id) => {
            setCreating(false);
            qc.invalidateQueries({ queryKey: ['/chats'] }).then(() => setOpenId(id));
          }}
        />
      )}
    </>
  );
}
