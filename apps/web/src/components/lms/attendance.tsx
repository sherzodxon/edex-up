'use client';

import { Check, Clock, X, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import {
  currentMonth,
  formatDateOnly,
  todayTashkent,
  uz,
  type AttendanceMonth,
  type AttendanceStatus,
} from '@edex/shared';
import { fullName } from '@/lib/options';
import { Card, cx, ErrorText, Input } from '../ui';
import { useLms } from './use-lms';

const t = uz.attendance;
const TONE: Record<AttendanceStatus, string> = {
  PRESENT: 'bg-brand-600 text-white ring-brand-600',
  LATE: 'bg-amber-500 text-white ring-amber-500',
  ABSENT: 'bg-alert-500 text-white ring-alert-500',
};
const ICON: Record<AttendanceStatus, LucideIcon> = { PRESENT: Check, LATE: Clock, ABSENT: X };

/** Tor ekranda oy boshidan emas, oxirgi o'tgan darsdan ochiladi */
const showToday = (table: HTMLTableElement | null) => {
  const box = table?.parentElement;
  const last = [...(table?.querySelectorAll<HTMLElement>('th[data-past]') ?? [])].at(-1);
  if (box && last) box.scrollLeft = last.offsetLeft + last.offsetWidth - box.clientWidth + 8;
};

/** Oylik jadval: o'quvchilar × dars kunlari (belgilash — «Dars jurnali»da). */
export function Attendance({ groupId }: { groupId: string }) {
  const [month, setMonth] = useState(currentMonth());
  const grid = useLms<AttendanceMonth>(groupId, `/attendance/month?month=${month}`, !!month);
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="font-semibold">{t.monthGrid}</h3>
        <Input type="month" aria-label={uz.finance.month} className="w-44" value={month} onChange={(e) => setMonth(e.target.value)} />
      </div>
      <ErrorText>{grid.error?.message}</ErrorText>
      {grid.data && (
        <div className="overflow-x-auto">
          <table className="text-xs" ref={showToday}>
            <thead>
              <tr className="text-sand-500">
                <th className="sticky left-0 bg-white py-1 pr-3 text-left font-medium" />
                {grid.data.dates.map((d) => (
                  <th key={d} data-past={d <= todayTashkent() || undefined} className="px-1 py-1 font-medium" title={formatDateOnly(d)}>
                    {d.slice(8)}
                  </th>
                ))}
                <th className="px-2 py-1 text-left font-medium" />
              </tr>
            </thead>
            <tbody>
              {grid.data.students.map(({ student, marks }) => {
                const v = Object.values(marks);
                return (
                  <tr key={student.id} className="border-t border-sand-100">
                    <td className="sticky left-0 bg-white py-1.5 pr-3 font-medium whitespace-nowrap">{fullName(student)}</td>
                    {grid.data!.dates.map((d) => (
                      <td key={d} className="px-0.5 py-1 text-center">
                        {marks[d] ? (
                          <span
                            title={uz.attendanceStatus[marks[d]]}
                            className={cx('inline-grid size-6 place-items-center rounded-md font-bold', TONE[marks[d]])}
                          >
                            {(() => {
                              const I = ICON[marks[d]];
                              return <I className="size-3.5" aria-hidden strokeWidth={3} />;
                            })()}
                          </span>
                        ) : (
                          <span title={t.notMarked} className="inline-block size-6 rounded-md bg-sand-100" />
                        )}
                      </td>
                    ))}
                    <td className="px-2 whitespace-nowrap text-ink-muted">
                      {t.stats(v.filter((x) => x === 'PRESENT').length, v.filter((x) => x === 'LATE').length, v.filter((x) => x === 'ABSENT').length)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
