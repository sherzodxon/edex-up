'use client';

import { useSyncExternalStore } from 'react';

/** Chrome/Edge o'rnatish oynasi: hodisa sahifa ochilishida bir marta keladi, shuning uchun modul yuklanganda ushlab qolinadi. */
type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
type State = { event: PromptEvent | null; installed: boolean };

const SERVER: State = { event: null, installed: false };
let state = SERVER;
const subs = new Set<() => void>();
const set = (s: Partial<State>) => {
  state = { ...state, ...s };
  subs.forEach((f) => f());
};

if (typeof window !== 'undefined') {
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  state = { event: null, installed: standalone };
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    set({ event: e as PromptEvent });
  });
  window.addEventListener('appinstalled', () => set({ event: null, installed: true }));
}

export function useInstall() {
  const s = useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => state,
    () => SERVER,
  );
  return {
    installed: s.installed,
    /** null — brauzer o'zi o'rnata olmaydi (iOS, Firefox), qo'llanma ko'rsatiladi */
    install:
      s.event &&
      (async () => {
        await s.event!.prompt();
        await s.event!.userChoice;
        // hodisa faqat bir marta ishlatiladi
        set({ event: null });
      }),
  };
}

export function platform(): 'ios' | 'android' | 'desktop' {
  const ua = navigator.userAgent;
  // iPadOS o'zini Mac deb ko'rsatadi
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  return /Android/.test(ua) ? 'android' : 'desktop';
}
