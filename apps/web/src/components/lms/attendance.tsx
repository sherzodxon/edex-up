'use client';

import { Check, Clock, X, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  ATTENDANCE_STATUSES,
  currentMonth,
  formatDateOnly,
  todayTashkent,
  uz,
  type AttendanceDay,
  type AttendanceMonth,
  type AttendanceStatus,
} from '@edex/shared';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { Badge, Button, Card, cx, ErrorText, Input, Spinner } from '../ui';
import { useLms } from './use-lms';

const t = uz.attendance;
const TONE: Record<AttendanceStatus, string> = {
  PRESENT: 'bg-brand-600 text-white ring-brand-600',
  LATE: 'bg-amber-500 text-white ring-amber-500',
  ABSENT: 'bg-alert-500 text-white ring-alert-500',
};
const ICON: Record<AttendanceStatus, LucideIcon> = { PRESENT: Check, LATE: Clock, ABSENT: X };

/** Dars kuni bo'yicha belgilash (ustoz/admin). */
function DayMarker({ groupId }: { groupId: string }) {
  const [date, setDate] = useState(todayTashkent());
  const day = useLms<AttendanceDay>(groupId, `/attendance?date=${date}`, !!date);
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  const [msg, setMsg] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setMarks(Object.fromEntries((day.data?.students ?? []).filter((s) => s.status).map((s) => [s.student.id, s.status!])));
  }, [day.data]);

  async function save() {
    setBusy(true);
    setError(undefined);
    try {
      const records = Object.entries(marks).map(([studentId, status]) => ({ studentId, status }));
      await api.put(`/groups/${groupId}/attendance`, { date, records });
      setMsg(t.saved);
      day.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const students = day.data?.students ?? [];
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input type="date" aria-label={t.date} className="w-44" max={todayTashkent()} value={date} onChange={(e) => {
            setDate(e.target.value);
            setMsg(undefined);
          }}
        />
        <Button size="sm" variant="secondary" onClick={() => setMarks(Object.fromEntries(students.map((s) => [s.student.id, 'PRESENT'])))}>
          {t.allPresent}
        </Button>
        {day.data && !day.data.isLessonDay && <span className="text-xs text-amber-700">{t.noLessonToday}</span>}
      </div>
      {day.isLoading && <Spinner />}
      <ul className="divide-y divide-sand-100">
        {students.map(({ student, source }) => (
          <li key={student.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="flex items-center gap-1.5 text-sm font-medium">
              {fullName(student)}
              {source === 'FACE' && <Badge tone="brand">{uz.face.faceBadge}</Badge>}
              {source === 'GEO' && <Badge tone="brand">{uz.checkin.geoBadge}</Badge>}
            </span>
            <div className="flex gap-1" role="radiogroup" aria-label={fullName(student)}>
              {ATTENDANCE_STATUSES.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={marks[student.id] === s}
                  onClick={() => setMarks({ ...marks, [student.id]: s })}
                  className={cx(
                    'inline-flex min-h-9 items-center gap-1 rounded-lg px-3 text-xs font-semibold ring-1 transition-colors',
                    marks[student.id] === s ? TONE[s] : 'bg-white text-ink-muted ring-sand-200 hover:bg-sand-100',
                  )}
                >
                  {(() => {
                    const I = ICON[s];
                    return <I className="size-3.5" aria-hidden strokeWidth={2.5} />;
                  })()}
                  {uz.attendanceStatus[s]}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <ErrorText>{error}</ErrorText>
      <div className="mt-3 flex items-center gap-3">
        <Button onClick={save} disabled={busy || !Object.keys(marks).length}>
          {busy ? uz.common.loading : t.save}
        </Button>
        {msg && <span className="text-sm text-brand-700">{msg}</span>}
      </div>
    </Card>
  );
}

/** Oylik jadval: o'quvchilar × dars kunlari. */
function MonthGrid({ groupId }: { groupId: string }) {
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
          <table className="text-xs">
            <thead>
              <tr className="text-sand-500">
                <th className="sticky left-0 bg-white py-1 pr-3 text-left font-medium" />
                {grid.data.dates.map((d) => (
                  <th key={d} className="px-1 py-1 font-medium" title={formatDateOnly(d)}>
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

export function Attendance({ groupId, staff }: { groupId: string; staff: boolean }) {
  return (
    <div className="space-y-4">
      {staff && <DayMarker groupId={groupId} />}
      <MonthGrid groupId={groupId} />
    </div>
  );
}
