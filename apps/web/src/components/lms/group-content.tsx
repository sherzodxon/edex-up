'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { canDo, uz, type AssistantPermission, type CourseType, type GroupInfo } from '@edex/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Tour } from '../tour';
import { cx, EmptyState } from '../ui';
import { Assignments } from './assignments';
import { Attendance } from './attendance';
import { Coins } from './coins';
import { GroupScores } from './group-scores';
import { Journal } from './journal';
import { Lessons } from './lessons';
import { MyScores } from './my-scores';
import { Units } from './units';
import { GroupPlanTab } from '../plan/group-plan';
import { FoundationTab } from '../foundation/group-tab';

/** Tablar qatori: sig'magani bor tomoni xiralashadi — yana tab borligi bilinsin. */
function TabRow({ active, children }: { active?: string; children: React.ReactNode[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const check = () => setMore({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    const watch = new ResizeObserver(check);
    watch.observe(el);
    for (const tab of el.children) watch.observe(tab);
    el.addEventListener('scroll', check, { passive: true });
    return () => {
      watch.disconnect();
      el.removeEventListener('scroll', check);
    };
  }, []);
  // tanlangan tab o'rtada tursin; tablar soni keyin ham o'zgaradi (guruh ma'lumoti kelgach)
  useEffect(() => {
    const el = box.current;
    const tab = el?.querySelector<HTMLElement>('[aria-selected=true]');
    if (el && tab) el.scrollLeft = tab.offsetLeft - (el.clientWidth - tab.offsetWidth) / 2;
  }, [active, children.length]);
  // chetidagi 1.5rem — strelka joyi, undan ichkarida matn asta xiralashadi
  const edge = (on: boolean, side: string) => (on ? `linear-gradient(to ${side}, transparent 1.5rem, black 3.5rem)` : 'linear-gradient(black, black)');
  const mask = `${edge(more.left, 'right')}, ${edge(more.right, 'left')}`;
  return (
    <div className="relative mb-4 rounded-xl bg-sand-100">
      <div ref={box} role="tablist" style={more.left || more.right ? { maskImage: mask, maskComposite: 'intersect' } : undefined} className="flex gap-1 overflow-x-auto p-1">
        {children}
      </div>
      {more.right && <ChevronRight className="pointer-events-none absolute top-1/2 right-1 size-5 -translate-y-1/2 text-ink-muted" aria-hidden />}
      {more.left && <ChevronLeft className="pointer-events-none absolute top-1/2 left-1 size-5 -translate-y-1/2 text-ink-muted" aria-hidden />}
    </div>
  );
}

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
    ...(can('LESSONS') ? [{ key: 'assignments', label: uz.lms.tabAssignments, node: <Assignments groupId={groupId} staff={staff} language={courseType === 'LANGUAGE'} /> }] : []),
    ...(can('GRADES') ? [{ key: 'grades', label: uz.myScores.tab, node: staff ? <GroupScores groupId={groupId} /> : <MyScores groupId={groupId} /> }] : []),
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
      <TabRow active={active}>
        {tabs.map((tab) => (
          <button
            key={tab.key}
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
      </TabRow>
      {tabs.find((tab) => tab.key === active)?.node}
      {user?.role === 'TEACHER' && <Tour id="GROUP" />}
    </div>
  );
}
