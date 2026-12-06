'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, MessageCircle, MessageSquarePlus, MessagesSquare, Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatDateTimeTashkent, uz, type ChatContacts, type ChatListItem, type ChatMessageRow } from '@edex/shared';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { Badge, Button, Card, cx, EmptyState, ErrorText, Input, Modal, PageHeader, Spinner } from './ui';
import { toast } from '@/components/feedback';

const t = uz.chat;
const POLL_MS = 5000;

function Thread({ chat, onBack }: { chat: ChatListItem; onBack: () => void }) {
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const msgs = useQuery({
    queryKey: ['/chats', chat.id, 'messages'],
    queryFn: () => api.get<ChatMessageRow[]>(`/chats/${chat.id}/messages`),
    refetchInterval: POLL_MS,
  });
  const send = useMutation({
    mutationFn: (body: string) => api.post(`/chats/${chat.id}/messages`, { text: body }),
    onSuccess: () => {
      setText('');
      qc.invalidateQueries({ queryKey: ['/chats'] });
    },
  });
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' }); // yangi Chrome Promise qaytaradi — cleanup bo'lib qolmasin
  }, [msgs.data?.length]);

  return (
    <Card className="flex h-[70dvh] flex-col p-0">
      <div className="flex items-center gap-3 border-b border-sand-200 px-4 py-3">
        <button type="button" className="text-sm text-brand-700 md:hidden" onClick={onBack}>
          <ChevronLeft className="inline size-4" aria-hidden /> {uz.common.back}
        </button>
        <div>
          <div className="font-semibold">{chat.title}</div>
          {chat.subtitle && <div className="text-xs text-ink-muted">{chat.subtitle}</div>}
        </div>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-4">
        {msgs.isLoading && <Spinner />}
        {msgs.data?.length === 0 && <EmptyState bare small icon={MessageCircle} text={t.empty} />}
        {msgs.data?.map((m) => (
          <div key={m.id} className={cx('flex', m.mine ? 'justify-end' : 'justify-start')}>
            <div className={cx('max-w-[80%] rounded-2xl px-3 py-2 text-sm', m.mine ? 'bg-brand-600 text-white' : 'bg-sand-100 text-ink')}>
              {!m.mine && chat.kind === 'GROUP' && <div className="text-xs font-semibold text-brand-700">{fullName(m.sender)}</div>}
              <div className="whitespace-pre-wrap">{m.text}</div>
              <div className={cx('mt-0.5 text-right text-[10px]', m.mine ? 'text-white/70' : 'text-ink-muted')}>
                {formatDateTimeTashkent(m.createdAt)}
              </div>
            </div>
          </div>
        ))}
        <div ref={end} />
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
      {c.isLoading && <Spinner />}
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
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const chats = useQuery({ queryKey: ['/chats'], queryFn: () => api.get<ChatListItem[]>('/chats'), refetchInterval: POLL_MS });
  const list = (chats.data ?? []).filter((c) => c.title.toLowerCase().includes(q.toLowerCase()));
  const unread = (chats.data ?? []).reduce((s, c) => s + c.unread, 0);
  const current = chats.data?.find((c) => c.id === openId) ?? null;

  return (
    <>
      <PageHeader title={t.title} actions={<Button onClick={() => setCreating(true)}>
            <MessageSquarePlus className="size-4" aria-hidden />
            {t.newChat}
          </Button>} />
      <p className="-mt-2 mb-3 text-sm text-ink-muted">{t.unread(unread)}</p>
      <div className="grid gap-4 md:grid-cols-[320px_1fr]">
        <div className={cx('space-y-2', current && 'hidden md:block')}>
          <Input placeholder={t.search} value={q} onChange={(e) => setQ(e.target.value)} />
          <ErrorText>{chats.error?.message}</ErrorText>
          {chats.isLoading && <Spinner />}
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
                    </span>
                    <span className="block truncate text-xs text-ink-muted">
                      {c.lastMessage ? `${c.lastMessage.mine ? `${t.you}: ` : ''}${c.lastMessage.text}` : (c.subtitle ?? '')}
                    </span>
                  </span>
                  {c.unread > 0 && <span className="rounded-full bg-brand-600 px-2 py-0.5 text-xs font-bold text-white">{c.unread}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
        {current ? (
          <Thread key={current.id} chat={current} onBack={() => setOpenId(null)} />
        ) : (
          <Card className="hidden h-[70dvh] place-items-center md:grid">
            <EmptyState bare icon={MessagesSquare} text={t.empty} />
          </Card>
        )}
      </div>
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
