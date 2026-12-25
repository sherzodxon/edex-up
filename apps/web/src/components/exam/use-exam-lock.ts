import { useEffect, type RefObject } from 'react';

/**
 * Test paytida sahifa qulflanadi: testdan boshqa hamma narsa (sidebar, sarlavha, tablar) `inert` va xira
 * (globals.css `[data-exam-locked]`), «orqaga» tugmasi shu sahifada qoldiradi, yopish/yangilashda brauzer ogohlantiradi.
 * Boshqa tab yoki oynaga o'tishni brauzer taqiqlashga ruxsat bermaydi — u chiqish sifatida sanaladi (Solver).
 */
export function useExamLock(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const locked: HTMLElement[] = [];
    // testning o'zidan body'gacha: yo'ldagi har bir yonma-yon element yopiladi (body ichidagilar emas — tasdiq oynasi va xabarlar o'sha yerda)
    for (let el = ref.current; el?.parentElement && el.parentElement !== document.body; el = el.parentElement)
      for (const x of el.parentElement.children)
        if (x !== el && x instanceof HTMLElement && !x.inert) {
          x.inert = true;
          x.dataset.examLocked = '';
          locked.push(x);
        }

    const stay = () => history.pushState(null, '', location.href);
    stay();
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('popstate', stay);
    window.addEventListener('beforeunload', warn);
    return () => {
      for (const x of locked) {
        x.inert = false;
        delete x.dataset.examLocked;
      }
      window.removeEventListener('popstate', stay);
      window.removeEventListener('beforeunload', warn);
    };
  }, [ref]);
}
