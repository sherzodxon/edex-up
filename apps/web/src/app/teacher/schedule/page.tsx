'use client';

import { uz } from '@edex/shared';
import { WeekCalendar } from '@/components/schedule/week-calendar';
import { PageHeader } from '@/components/ui';

export default function TeacherSchedulePage() {
  return (
    // bu yerda filtrlar yo'q: jadvalga ko'proq joy
    <div style={{ '--grid-top': '12.5rem' } as React.CSSProperties}>
      <PageHeader title={uz.nav.schedule} />
      <WeekCalendar path="/teacher/schedule/week" groupHref="/teacher/groups" />
    </div>
  );
}
