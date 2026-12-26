'use client';

import { useState } from 'react';
import { uz } from '@edex/shared';
import { LeftReportView } from '@/components/retention/left-report';
import { RiskList } from '@/components/retention/risk-list';
import { cx, PageHeader } from '@/components/ui';

const t = uz.retention;
const TABS = ['risk', 'left'] as const;

export default function RetentionPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('risk');
  return (
    <>
      <PageHeader
        title={uz.nav.retention}
        actions={
          <div role="tablist" aria-label={uz.nav.retention} className="flex gap-1 rounded-xl bg-sand-100 p-1">
            {TABS.map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={cx('rounded-lg px-3 py-1.5 text-sm font-medium transition', tab === k ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink')}
              >
                {t[k]}
              </button>
            ))}
          </div>
        }
      />
      {tab === 'risk' ? <RiskList /> : <LeftReportView />}
    </>
  );
}
