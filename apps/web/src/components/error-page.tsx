'use client';

import { RotateCw, TriangleAlert } from 'lucide-react';
import { useEffect } from 'react';
import { uz } from '@edex/shared';
import { Button, EmptyState } from './ui';

/**
 * Sahifa kutilmagan xato bilan yiqilganda (har panelning `error.tsx` i): menyu joyida qoladi.
 * To'liq qayta yuklanadi, `reset()` emas: xatoga sabab bo'lgan eski javob keshda, eski kod esa xotirada qolgan bo'ladi.
 */
export function ErrorPage({ error }: { error: Error }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div role="alert" className="mx-auto w-full max-w-xl p-4">
      <EmptyState
        icon={TriangleAlert}
        text={uz.common.pageError}
        hint={uz.common.pageErrorHint}
        action={
          <Button keepLabel onClick={() => window.location.reload()}>
            <RotateCw className="size-4" aria-hidden />
            {uz.common.retry}
          </Button>
        }
      />
    </div>
  );
}
