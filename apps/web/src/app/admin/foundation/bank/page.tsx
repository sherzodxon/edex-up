'use client';

import { uz } from '@edex/shared';
import { FoundationBankPage } from '@/components/foundation/bank';
import { BackLink } from '@/components/ui';

export default function AdminFoundationBankPage() {
  return (
    <>
      <BackLink href="/admin/foundation" label={uz.foundation.results} />
      <FoundationBankPage />
    </>
  );
}
