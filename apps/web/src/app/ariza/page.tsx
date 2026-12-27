import type { Metadata } from 'next';
import { Suspense } from 'react';
import { uz } from '@edex/shared';
import { BrandBackdrop } from '@/components/brand/BrandBackdrop';
import { ApplyForm } from '@/components/leads/apply-form';
import { Skeleton } from '@/components/ui';

export const metadata: Metadata = {
  title: `${uz.apply.title} — EdEx Academy`,
  description: uz.apply.subtitle,
  openGraph: { title: `${uz.apply.title} — EdEx Academy`, description: uz.apply.subtitle },
};

/** Ochiq ariza sahifasi: /ariza?manba=instagram */
export default function ApplyPage() {
  return (
    <main className="relative flex min-h-dvh items-center justify-center p-4 py-8">
      <BrandBackdrop />
      <Suspense fallback={<Skeleton kind="form" />}>
        <ApplyForm />
      </Suspense>
    </main>
  );
}
