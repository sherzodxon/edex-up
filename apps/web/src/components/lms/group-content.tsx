'use client';

import { useState } from 'react';
import { uz, type CourseType } from '@edex/shared';
import { cx } from '../ui';
import { Assignments } from './assignments';
import { Attendance } from './attendance';
import { Coins } from './coins';
import { Lessons } from './lessons';
import { Units } from './units';
import { GroupPlanTab } from '../plan/group-plan';

/** Guruh kontenti: kompyuter kursida video darslar, til kursida unitlar, ikkalasida vazifalar. */
export function GroupContent({
  groupId,
  courseType,
  staff,
  studentsTab,
}: {
  groupId: string;
  courseType: CourseType | null | undefined;
  staff: boolean;
  studentsTab?: React.ReactNode;
}) {
  const tabs = [
    ...(studentsTab ? [{ key: 'students', label: uz.lms.tabStudents, node: studentsTab }] : []),
    { key: 'plan', label: staff ? uz.plan.title : uz.plan.passed, node: <GroupPlanTab groupId={groupId} staff={staff} /> },
    ...(courseType !== 'LANGUAGE' ? [{ key: 'lessons', label: uz.lms.tabLessons, node: <Lessons groupId={groupId} staff={staff} /> }] : []),
    ...(courseType !== 'COMPUTER' ? [{ key: 'units', label: uz.lms.tabUnits, node: <Units groupId={groupId} staff={staff} /> }] : []),
    { key: 'assignments', label: uz.lms.tabAssignments, node: <Assignments groupId={groupId} staff={staff} /> },
    { key: 'attendance', label: uz.attendance.tab, node: <Attendance groupId={groupId} staff={staff} /> },
    ...(staff ? [{ key: 'coins', label: uz.coins.tab, node: <Coins groupId={groupId} /> }] : []),
  ];
  const [active, setActive] = useState(tabs[0].key);

  return (
    <div>
      <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-sand-100 p-1">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={active === tab.key}
            onClick={() => setActive(tab.key)}
            className={cx(
              'shrink-0 rounded-lg px-4 py-2 text-sm font-medium transition-colors',
              active === tab.key ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.find((tab) => tab.key === active)?.node}
    </div>
  );
}
