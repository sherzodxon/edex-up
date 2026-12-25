'use client';

import { CircleCheck, Download, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { uz } from '@edex/shared';
import { platform, useInstall } from '@/lib/install';
import { Button, Card, cx, Logo, Modal } from './ui';

const t = uz.install;
const HIDE = 'install-banner-hidden';

/** Ilovani (PWA) o'rnatish. `banner` — bosh sahifada, yopiladigan; aks holda sozlama kartasi. */
export function InstallCard({ banner }: { banner?: boolean }) {
  const { installed, install } = useInstall();
  const [steps, setSteps] = useState<readonly string[] | null>(null);
  // server va birinchi render bir xil bo'lsin: holat faqat brauzerda ma'lum
  const [shown, setShown] = useState(false);
  useEffect(() => setShown(!banner || !localStorage.getItem(HIDE)), [banner]);
  if (!shown || (banner && installed)) return null;

  return (
    <>
      <Card className={cx('flex items-center gap-4', banner && 'mb-4')}>
        <Logo className="size-12" />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{installed ? t.installed : t.title}</h2>
          {!installed && (
            <>
              <p className="text-sm text-ink-muted">{t.text}</p>
              <Button size="sm" keepLabel className="mt-2" onClick={() => (install ? void install() : setSteps(t[platform()]))}>
                <Download className="size-4" aria-hidden />
                {install ? t.button : t.how}
              </Button>
            </>
          )}
        </div>
        {installed && <CircleCheck className="size-6 shrink-0 text-brand-600" aria-hidden />}
        {banner && (
          <Button
            variant="ghost"
            size="sm"
            aria-label={t.later}
            title={t.later}
            className="size-9 self-start px-0"
            onClick={() => {
              localStorage.setItem(HIDE, '1');
              setShown(false);
            }}
          >
            <X className="size-5" aria-hidden />
          </Button>
        )}
      </Card>
      {steps && (
        <Modal title={t.how} onClose={() => setSteps(null)}>
          <ol className="space-y-3">
            {steps.map((s, i) => (
              <li key={s} className="flex items-center gap-3 rounded-2xl bg-sand-50 p-4">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-600 font-mono text-sm font-semibold text-white">{i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
        </Modal>
      )}
    </>
  );
}
