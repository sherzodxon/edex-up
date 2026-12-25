'use client';

/**
 * Dashboard grafiklari (Recharts). Ranglar — brend tokenlari (CSS o'zgaruvchilar), matn — ink ranglarida,
 * to'r chiziqlari yengil, har birida hover tooltip.
 */
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, PolarAngleAxis, RadialBar, RadialBarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMonth, formatSum, uz, type AdminStats, type LeadReport } from '@edex/shared';
import { cx } from './ui';

const C = {
  brand: 'var(--color-brand-600)',
  brandSoft: 'var(--color-brand-300)',
  amber: '#d99a06',
  sand: 'var(--color-sand-400)',
  grid: 'var(--color-sand-200)',
  ink: 'var(--color-ink-muted)',
};
const tick = { fill: C.ink, fontSize: 12, fontFamily: 'var(--font-sans)' };
// o'q raqamlari — oddiy shrift (mono'dagi nuqtali 0 kichikda 8 ga o'xshaydi)
const monoTick = { ...tick, fontVariantNumeric: 'tabular-nums' };
const short = (n: number) => (n >= 1e6 ? `${Math.round(n / 1e5) / 10} mln` : n >= 1e3 ? `${Math.round(n / 1e3)} ming` : String(n));

/** Tooltip kartasi (brend uslubida) */
function Tip({ title, rows }: { title: string; rows: { label: string; value: string; color?: string }[] }) {
  return (
    <div className="rounded-xl bg-white px-3 py-2 text-xs shadow-[0_12px_30px_-12px_rgba(15,26,10,0.35)] ring-1 ring-sand-200">
      <div className="mb-1 font-semibold text-ink">{title}</div>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2 text-ink-soft">
          {r.color && <span className="size-2 rounded-full" style={{ background: r.color }} aria-hidden />}
          {r.label}
          <span className="ml-auto pl-3 font-mono font-semibold text-ink tabular-nums">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

/** Oxirgi 6 oy to'lovlari: ustunlar, joriy oy to'q rangda. */
export function PaymentsChart({ data }: { data: AdminStats['payments'] }) {
  const rows = data.map((d) => ({ ...d, label: formatMonth(d.month).split(' ')[0] }));
  return (
    <div className="h-64" role="img" aria-label={rows.map((r) => `${r.label}: ${formatSum(r.sum)}`).join(', ')}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={C.grid} strokeDasharray="3 4" />
          <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={false} />
          <YAxis tickFormatter={short} tick={monoTick} tickLine={false} axisLine={false} width={56} />
          <Tooltip
            cursor={{ fill: 'var(--color-sand-100)' }}
            content={({ active, payload }) =>
              active && payload?.[0] ? <Tip title={formatMonth(payload[0].payload.month)} rows={[{ label: uz.admin.dashPayments, value: formatSum(payload[0].payload.sum), color: C.brand }]} /> : null
            }
          />
          <Bar dataKey="sum" radius={[6, 6, 0, 0]} maxBarSize={48}>
            {rows.map((r, i) => (
              <Cell key={r.month} fill={i === rows.length - 1 ? C.brand : C.brandSoft} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const STATUS = [
  { key: 'ACTIVE', color: C.brand },
  { key: 'FROZEN', color: C.amber },
  { key: 'LEFT', color: C.sand },
] as const;

/** O'quvchilar holati: halqa diagramma, markazda jami; yonida yozuvlar (rang yolg'iz o'zi ma'no bermaydi). */
export function StatusDonut({ s }: { s: AdminStats['byStatus'] }) {
  const total = s.ACTIVE + s.FROZEN + s.LEFT;
  const rows = STATUS.map((x) => ({ name: uz.studentStatus[x.key], value: s[x.key], color: x.color }));
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative size-44 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={rows} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="100%" paddingAngle={2} stroke="var(--color-white, #fff)" strokeWidth={2}>
              {rows.map((r) => (
                <Cell key={r.name} fill={r.color} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) =>
                active && payload?.[0] ? (
                  <Tip title={String(payload[0].name)} rows={[{ label: uz.admin.statsStudents, value: `${payload[0].value} · ${Math.round((Number(payload[0].value) / total) * 100)}%`, color: payload[0].payload.color }]} />
                ) : null
              }
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="font-mono text-2xl font-semibold tabular-nums">{total}</div>
            <div className="text-xs text-ink-muted">{uz.admin.statsStudents}</div>
          </div>
        </div>
      </div>
      <ul className="w-full space-y-2 text-sm">
        {rows.map((r) => (
          <li key={r.name} className="flex items-center gap-2">
            <span className="size-2.5 rounded-full" style={{ background: r.color }} aria-hidden />
            {r.name}
            <span className="ml-auto font-mono text-ink-muted tabular-nums">
              {r.value} · {total ? Math.round((r.value / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Kurslar bo'yicha o'quvchilar: gorizontal ustunlar. */
export function CourseBars({ data }: { data: AdminStats['byCourse'] }) {
  return (
    <div style={{ height: Math.max(140, data.length * 44 + 24) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 40, left: 0, bottom: 0 }}>
          <CartesianGrid horizontal={false} stroke={C.grid} strokeDasharray="3 4" />
          <XAxis type="number" allowDecimals={false} tick={monoTick} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="name" width={120} tick={{ ...tick, fill: 'var(--color-ink)' }} tickLine={false} axisLine={false} />
          <Tooltip
            cursor={{ fill: 'var(--color-sand-100)' }}
            content={({ active, payload }) =>
              active && payload?.[0] ? (
                <Tip
                  title={payload[0].payload.name}
                  rows={[
                    { label: uz.admin.statsStudents, value: String(payload[0].payload.students), color: C.brand },
                    { label: uz.admin.statsGroups, value: String(payload[0].payload.groups) },
                  ]}
                />
              ) : null
            }
          />
          <Bar dataKey="students" fill={C.brand} radius={[0, 6, 6, 0]} maxBarSize={22} label={{ position: 'right', fill: 'var(--color-ink-soft)', fontSize: 12, fontWeight: 600 }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Davomat (joriy oy, %): yarim doira ko'rsatkich. */
export function AttendanceGauge({ rate }: { rate: number | null }) {
  const v = rate === null ? 0 : Math.round(rate * 100);
  const color = rate === null ? C.sand : v >= 80 ? C.brand : C.amber;
  return (
    <div className="relative mx-auto h-40 w-full max-w-64">
      <ResponsiveContainer width="100%" height="100%">
        <RadialBarChart data={[{ v }]} startAngle={180} endAngle={0} innerRadius="78%" outerRadius="100%" cy="80%">
          <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
          <RadialBar dataKey="v" cornerRadius={8} fill={color} background={{ fill: 'var(--color-sand-100)' }} />
        </RadialBarChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-x-0 bottom-5 text-center">
        <div className={cx('font-mono text-3xl font-semibold tabular-nums', rate === null && 'text-ink-muted')}>{rate === null ? uz.common.none : `${v}%`}</div>
        <div className="text-xs text-ink-muted">{uz.admin.statsAttendance}</div>
      </div>
    </div>
  );
}

const FLOW = [
  { key: 'created', label: uz.leadReport.created, color: '#4f46e5' },
  { key: 'won', label: uz.leadReport.won, color: 'var(--color-brand-500)' },
  { key: 'lost', label: uz.leadReport.lost, color: 'var(--color-alert-600)' },
] as const;

/** Lidlar oylar kesimida: qo'shildi / o'quvchi bo'ldi / yo'qotildi. Yozuvlar — oddiy matnda, rang faqat belgi. */
export function LeadFlowChart({ data }: { data: LeadReport['flow'] }) {
  const rows = data.map((d) => ({ ...d, label: formatMonth(d.month).split(' ')[0].slice(0, 3) }));
  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
        {FLOW.map((x) => (
          <li key={x.key} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ background: x.color }} aria-hidden />
            {x.label}
          </li>
        ))}
      </ul>
      <div className="h-64" role="img" aria-label={data.map((d) => `${formatMonth(d.month)}: ${FLOW.map((x) => `${x.label} ${d[x.key]}`).join(', ')}`).join('; ')}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barGap={2}>
            <CartesianGrid vertical={false} stroke={C.grid} strokeDasharray="3 4" />
            <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={false} />
            <YAxis allowDecimals={false} tick={monoTick} tickLine={false} axisLine={false} width={32} />
            <Tooltip
              cursor={{ fill: 'var(--color-sand-100)' }}
              content={({ active, payload }) =>
                active && payload?.[0] ? (
                  <Tip title={formatMonth(payload[0].payload.month)} rows={FLOW.map((x) => ({ label: x.label, value: String(payload[0].payload[x.key]), color: x.color }))} />
                ) : null
              }
            />
            {FLOW.map((x) => (
              <Bar key={x.key} dataKey={x.key} fill={x.color} radius={[4, 4, 0, 0]} maxBarSize={18} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
