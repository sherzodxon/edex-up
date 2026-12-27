'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { canDo, uz, type AssistantPermission, type CourseType, type GroupInfo } from '@edex/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Tour } from '../tour';
import { cx, EmptyState } from '../ui';
import { Assignments } from './assignments';
import { Attendance } from './attendance';
import { Coins } from './coins';
import { Journal, showInRow } from './journal';
import { Lessons } from './lessons';
import { MyScores } from './my-scores';
import { Units } from './units';
import { GroupPlanTab } from '../plan/group-plan';
import { FoundationTab } from '../foundation/group-tab';

/** Guruh kontenti: darslar kurs rejasidan keladi, til kursida unitlar ham bor. «Eski darslar» — faqat avval qo'lda kiritilgani bo'lsa. */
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
  const { user } = useAuth();
  // yordamchi ustoz — faqat ruxsat berilgan bo'limlar (admin, asosiy ustoz, o'quvchi — hammasi)
  const can = (p: AssistantPermission) => !staff || canDo(user, p);
  // Foundation kursida — yo'nalish testi tabi (o'quvchi sahifasi bilan bir xil kalit, kesh umumiy)
  const info = useQuery({ queryKey: ['lms', groupId, 'info'], queryFn: () => api.get<GroupInfo>(`/groups/${groupId}`) });
  const foundation = !!info.data?.course?.isFoundation;
  const tabs = [
    ...(staff && (['ATTENDANCE', 'GRADES', 'HOMEWORK', 'COINS'] as const).some(can) ? [{ key: 'journal', label: uz.journal.tab, node: <Journal groupId={groupId} /> }] : []),
    ...(can('PLAN') ? [{ key: 'plan', label: staff ? uz.plan.title : uz.plan.passed, node: <GroupPlanTab groupId={groupId} staff={staff} /> }] : []),
    ...(info.data?.oldLessons && can('LESSONS') ? [{ key: 'lessons', label: uz.lms.tabLessons, node: <Lessons groupId={groupId} staff={staff} /> }] : []),
    ...(courseType !== 'COMPUTER' && can('LESSONS') ? [{ key: 'units', label: uz.lms.tabUnits, node: <Units groupId={groupId} staff={staff} /> }] : []),
    ...(can('LESSONS') ? [{ key: 'assignments', label: uz.lms.tabAssignments, node: <Assignments groupId={groupId} staff={staff} /> }] : []),
    ...(staff ? [] : [{ key: 'grades', label: uz.myScores.tab, node: <MyScores groupId={groupId} /> }]),
    ...(can('ATTENDANCE') ? [{ key: 'attendance', label: uz.attendance.tab, node: <Attendance groupId={groupId} /> }] : []),
    ...(staff && can('COINS') ? [{ key: 'coins', label: uz.coins.tab, node: <Coins groupId={groupId} /> }] : []),
    ...(foundation && can('EXAMS') ? [{ key: 'foundation', label: uz.foundation.title, node: <FoundationTab groupId={groupId} staff={staff} /> }] : []),
    ...(studentsTab ? [{ key: 'students', label: uz.lms.tabStudents, node: studentsTab }] : []),
  ];
  // havola bo'lim va kunni ko'rsatishi mumkin: ?tab=journal&date=2026-12-25
  const asked = useSearchParams().get('tab');
  const [active, setActive] = useState(tabs.some((x) => x.key === asked) ? asked! : tabs[0]?.key);
  if (!tabs.length) return <EmptyState icon={Lock} text={uz.assistant.noPermission} />;

  return (
    <div>
      <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-sand-100 p-1">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            ref={active === tab.key ? showInRow : undefined}
            type="button"
            role="tab"
            data-tour={`tab-${tab.key}`}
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
      {user?.role === 'TEACHER' && <Tour id="GROUP" />}
    </div>
  );
}
