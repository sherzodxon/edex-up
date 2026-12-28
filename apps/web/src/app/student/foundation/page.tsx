'use client';

import { uz } from '@edex/shared';
import { FoundationExamView } from '@/components/foundation/group-tab';
import { BackLink, PageHeader } from '@/components/ui';

export default function PersonalFoundationPage() {
  return (
    <>
      <BackLink href="/student" label={uz.nav.dashboard} />
      <PageHeader title={uz.foundation.title} />
      <FoundationExamView base="/student/foundation" />
    </>
  );
}
