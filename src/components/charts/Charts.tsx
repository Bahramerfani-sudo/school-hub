import { useId, useState, type ReactNode } from 'react';
import { BarChart3, Table2 } from 'lucide-react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatAverage, formatNumber } from '../../domain/grades';
import { cn } from '../../lib/cn';
import { EmptyState } from '../ui/primitives';

export const SERIES = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)', 'var(--series-6)', 'var(--series-7)', 'var(--series-8)'];
const GRID = 'var(--chart-grid)';
const AXIS = 'var(--chart-axis)';
const TICK = { fill: 'var(--c-ink-3)', fontSize: 12 };

export interface TableSpec {
  columns: string[];
  rows: (string | number)[][];
}

/** Rahmen für Diagramme mit umschaltbarer Tabellenansicht (barrierearm). */
export function ChartFrame({
  title,
  description,
  children,
  table,
  empty,
  height = 240,
  className,
  action,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  table?: TableSpec;
  empty?: { title: string; text?: ReactNode } | null;
  height?: number;
  className?: string;
  action?: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  const id = useId();
  return (
    <section className={cn('min-w-0 rounded-[20px] border border-line bg-surface print-break-avoid', className)} aria-labelledby={id}>
      <header className="flex items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <h2 id={id} className="text-[15px] font-semibold leading-6">
            {title}
          </h2>
          {description && <p className="text-[13px] leading-5 text-ink-3">{description}</p>}
        </div>
        <div className="no-print flex shrink-0 items-center gap-1">
          {action}
          {table && !empty && (
            <button
              type="button"
              onClick={() => setAsTable((v) => !v)}
              className="inline-flex size-8 items-center justify-center rounded-lg text-ink-3 hover:bg-sunken hover:text-ink"
              aria-pressed={asTable}
              aria-label={asTable ? 'Als Diagramm anzeigen' : 'Als Tabelle anzeigen'}
              title={asTable ? 'Als Diagramm anzeigen' : 'Als Tabelle anzeigen'}
            >
              {asTable ? <BarChart3 className="size-4" aria-hidden /> : <Table2 className="size-4" aria-hidden />}
            </button>
          )}
        </div>
      </header>
      <div className="px-3 pb-4 pt-2 sm:px-4">
        {empty ? (
          <EmptyState compact icon={BarChart3} title={empty.title}>
            {empty.text}
          </EmptyState>
        ) : asTable && table ? (
          <div className="max-h-[320px] overflow-auto px-1">
            <table className="w-full text-[13.5px]">
              <thead>
                <tr>
                  {table.columns.map((c) => (
                    <th key={c} className="border-b border-line px-2 py-2 text-left font-semibold text-ink-3">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((cell, j) => (
                      <td key={j} className="border-b border-line px-2 py-1.5 tnum">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ height }} className="w-full">
            {children}
          </div>
        )}
      </div>
    </section>
  );
}

function TooltipCard({ title, lines }: { title?: ReactNode; lines: { label: ReactNode; value: ReactNode; color?: string }[] }) {
  return (
    <div className="pointer-events-none min-w-36 rounded-xl border border-line bg-surface px-3 py-2 text-[12.5px] shadow-[var(--shadow-pop)]">
      {title && <div className="mb-1 font-semibold text-ink">{title}</div>}
      {lines.map((l, i) => (
        <div key={i} className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-ink-3">
            {l.color && <span className="size-2 rounded-full" style={{ background: l.color }} />}
            {l.label}
          </span>
          <span className="font-semibold text-ink tnum">{l.value}</span>
        </div>
      ))}
    </div>
  );
}

const GRADE_TICKS = [1, 2, 3, 4, 5, 6];

/** Achsenbeschriftung für Kategorien – lange Namen werden mit „…“ gekürzt, der volle Name steht im Tooltip. */
function CategoryTick(props: { x?: number; y?: number; payload?: { value: string } }) {
  const { x = 0, y = 0, payload } = props;
  const v = payload?.value ?? '';
  const label = v.length > 15 ? `${v.slice(0, 14)}…` : v;
  return (
    <text x={x - 6} y={y} dy={4} textAnchor="end" fill="var(--c-ink-2)" fontSize={12}>
      <title>{v}</title>
      {label}
    </text>
  );
}

export interface TrendPoint {
  x: string;
  label: string;
  average?: number | null;
  grade?: number | null;
  detail?: string;
}

/**
 * Notenverlauf: Y-Achse umgekehrt (1 oben), weil im deutschen System kleinere Zahlen besser sind.
 * Linie = laufender Durchschnitt, Punkte = Einzelnoten.
 */
export function GradeTrendChart({ points, showGrades = true, avgLabel = 'Durchschnitt' }: { points: TrendPoint[]; showGrades?: boolean; avgLabel?: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={points} margin={{ top: 12, right: 12, bottom: 0, left: -18 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="x" tick={TICK} tickLine={false} axisLine={{ stroke: AXIS }} minTickGap={24} tickFormatter={(v: string) => points.find((p) => p.x === v)?.label ?? v} />
        <YAxis reversed domain={[1, 6]} ticks={GRADE_TICKS} interval={0} tick={TICK} tickLine={false} axisLine={false} allowDecimals={false} width={44} padding={{ top: 6, bottom: 2 }} />
        <Tooltip
          cursor={{ stroke: AXIS, strokeWidth: 1 }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as TrendPoint;
            const lines = [];
            if (p.grade != null) lines.push({ label: p.detail ?? 'Note', value: formatAverage(p.grade, p.grade % 1 ? 2 : 0), color: 'var(--c-ink-3)' });
            if (p.average != null) lines.push({ label: avgLabel, value: formatAverage(p.average), color: 'var(--c-accent)' });
            return <TooltipCard title={p.label} lines={lines} />;
          }}
        />
        <Area type="monotone" dataKey="average" stroke="none" fill="var(--c-accent)" fillOpacity={0.08} baseValue={6} isAnimationActive={false} connectNulls />
        <Line type="monotone" dataKey="average" stroke="var(--c-accent)" strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: 'var(--c-surface)', strokeWidth: 2 }} connectNulls isAnimationActive={false} />
        {showGrades && <Scatter dataKey="grade" fill="var(--c-ink-3)" shape={(props: { cx?: number; cy?: number }) => (props.cx == null || props.cy == null ? <g /> : <circle cx={props.cx} cy={props.cy} r={4} fill="var(--c-ink-3)" stroke="var(--c-surface)" strokeWidth={2} />)} isAnimationActive={false} />}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** Einfache Durchschnittslinie (z. B. pro Monat oder Halbjahr), Y-Achse umgekehrt. */
export function AverageLineChart({ points, label = 'Durchschnitt' }: { points: { x: string; value: number | null; count?: number }[]; label?: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={points} margin={{ top: 12, right: 12, bottom: 0, left: -18 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="x" tick={TICK} tickLine={false} axisLine={{ stroke: AXIS }} minTickGap={16} />
        <YAxis reversed domain={[1, 6]} ticks={GRADE_TICKS} interval={0} tick={TICK} tickLine={false} axisLine={false} width={44} padding={{ top: 6, bottom: 2 }} />
        <Tooltip
          cursor={{ stroke: AXIS }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as { x: string; value: number | null; count?: number };
            return <TooltipCard title={p.x} lines={[{ label, value: formatAverage(p.value), color: 'var(--c-accent)' }, ...(p.count != null ? [{ label: 'Noten', value: p.count }] : [])]} />;
          }}
        />
        <Line type="monotone" dataKey="value" stroke="var(--c-accent)" strokeWidth={2} dot={{ r: 4, fill: 'var(--c-accent)', stroke: 'var(--c-surface)', strokeWidth: 2 }} activeDot={{ r: 6, stroke: 'var(--c-surface)', strokeWidth: 2 }} connectNulls isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export interface AvgRow {
  label: string;
  value: number | null;
  count?: number;
  sub?: string;
}

/**
 * Fächervergleich: Balkenlänge = 6 − Durchschnitt, damit längere Balken bessere Leistungen zeigen.
 * Achse und Tooltip zeigen die echten Notenwerte.
 */
export function AverageBars({ rows, series }: { rows: AvgRow[]; series?: { key: string; label: string; color: string; get: (r: AvgRow & Record<string, unknown>) => number | null }[] }) {
  const data = rows.map((r) => {
    const base: Record<string, unknown> = { ...r, score: r.value != null ? 6 - r.value : null };
    for (const s of series ?? []) {
      const v = s.get(r as AvgRow & Record<string, unknown>);
      base[s.key] = v != null ? 6 - v : null;
      base[`${s.key}_raw`] = v;
    }
    return base;
  });
  const height = Math.max(120, rows.length * (series ? 44 : 32) + 32);
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 0 }} barCategoryGap={series ? 10 : 6} barGap={2}>
          <CartesianGrid stroke={GRID} horizontal={false} />
          <XAxis type="number" domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tickFormatter={(v: number) => String(6 - v)} tick={TICK} tickLine={false} axisLine={{ stroke: AXIS }} />
          <YAxis type="category" dataKey="label" width={118} interval={0} tick={<CategoryTick />} tickLine={false} axisLine={false} />
          <Tooltip
            cursor={{ fill: 'var(--c-sunken)' }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as AvgRow & Record<string, unknown>;
              const lines = series
                ? series.map((s) => ({ label: s.label, value: formatAverage(p[`${s.key}_raw`] as number | null), color: s.color }))
                : [{ label: 'Durchschnitt', value: formatAverage(p.value), color: 'var(--c-accent)' }];
              if (p.count != null) lines.push({ label: 'Noten', value: String(p.count), color: '' });
              return <TooltipCard title={p.label} lines={lines} />;
            }}
          />
          {series ? (
            series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[0, 4, 4, 0]} maxBarSize={14} isAnimationActive={false} />)
          ) : (
            <Bar dataKey="score" fill="var(--c-accent)" radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false} />
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Säulen für Anzahlen (Noten 1–6, Karten pro Monat …). */
export function CountBars({ rows, color = 'var(--c-accent)', unit = '' }: { rows: { label: string; count: number; detail?: string }[]; color?: string; unit?: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -24 }} barCategoryGap="28%">
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="label" tick={TICK} tickLine={false} axisLine={{ stroke: AXIS }} interval="preserveStartEnd" minTickGap={4} />
        <YAxis allowDecimals={false} tick={TICK} tickLine={false} axisLine={false} width={44} />
        <Tooltip
          cursor={{ fill: 'var(--c-sunken)' }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as { label: string; count: number; detail?: string };
            return <TooltipCard title={p.detail ?? p.label} lines={[{ label: 'Anzahl', value: `${p.count}${unit}`, color }]} />;
          }}
        />
        <Bar dataKey="count" fill={color} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Stufenlinie für den aktiven Kartenstand mit Maßnahmenlinien. */
export function StepChart({ points }: { points: { x: string; label: string; value: number }[] }) {
  const max = Math.max(10, ...points.map((p) => p.value));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: -24 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="x" tick={TICK} tickLine={false} axisLine={{ stroke: AXIS }} minTickGap={24} tickFormatter={(v: string) => points.find((p) => p.x === v)?.label ?? v} />
        <YAxis domain={[0, max]} ticks={[0, 3, 5, 8, 10]} tick={TICK} tickLine={false} axisLine={false} width={44} allowDecimals={false} />
        <Tooltip
          cursor={{ stroke: AXIS }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as { label: string; value: number };
            return <TooltipCard title={p.label} lines={[{ label: 'Aktive Karten', value: p.value, color: 'var(--c-yellow)' }]} />;
          }}
        />
        <Line type="stepAfter" dataKey="value" stroke="var(--c-warn)" strokeWidth={2} dot={{ r: 4, fill: 'var(--c-yellow)', stroke: 'var(--c-surface)', strokeWidth: 2 }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function SimpleLine({ points, color = 'var(--c-accent)', label = 'Wert', domain }: { points: { x: string; value: number }[]; color?: string; label?: string; domain?: [number, number] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: -24 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="x" tick={TICK} tickLine={false} axisLine={{ stroke: AXIS }} minTickGap={16} />
        <YAxis domain={domain ?? [0, 'auto']} tick={TICK} tickLine={false} axisLine={false} width={44} allowDecimals={false} />
        <Tooltip
          cursor={{ stroke: AXIS }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as { x: string; value: number };
            return <TooltipCard title={p.x} lines={[{ label, value: p.value, color }]} />;
          }}
        />
        <Line type="monotone" dataKey="value" stroke={color} strokeWidth={2} dot={{ r: 4, fill: color, stroke: 'var(--c-surface)', strokeWidth: 2 }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export interface DonutRow {
  key: string;
  label: string;
  value: number;
  color: string;
}

/** Ringdiagramm für Anteile (höchstens sechs Segmente, Rest als „Weitere“), mit Legende. */
export function Donut({ rows, center, centerLabel }: { rows: DonutRow[]; center?: ReactNode; centerLabel?: string }) {
  const sorted = [...rows].filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
  const shown = sorted.length > 6 ? [...sorted.slice(0, 5), { key: 'rest', label: 'Weitere', value: sorted.slice(5).reduce((a, r) => a + r.value, 0), color: 'var(--c-ink-3)' }] : sorted;
  const total = shown.reduce((a, r) => a + r.value, 0);
  return (
    <div className="flex h-full flex-col items-center gap-4 sm:flex-row">
      <div className="relative h-[180px] w-[180px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={shown} dataKey="value" nameKey="label" innerRadius={58} outerRadius={84} paddingAngle={shown.length > 1 ? 2 : 0} stroke="var(--c-surface)" strokeWidth={2} isAnimationActive={false}>
              {shown.map((r) => (
                <Cell key={r.key} fill={r.color} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const p = payload[0].payload as DonutRow;
                return <TooltipCard title={p.label} lines={[{ label: 'Anzahl', value: p.value, color: p.color }, { label: 'Anteil', value: `${formatNumber((p.value / total) * 100, 0)} %` }]} />;
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[24px] font-semibold leading-none">{center ?? total}</span>
          {centerLabel && <span className="mt-1 text-[12px] text-ink-3">{centerLabel}</span>}
        </div>
      </div>
      <ul className="w-full min-w-0 space-y-1.5 text-[13px]">
        {shown.map((r) => (
          <li key={r.key} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-ink-2">{r.label}</span>
            <span className="font-semibold tnum">{r.value}</span>
            <span className="w-10 text-right text-ink-3 tnum">{formatNumber((r.value / total) * 100, 0)} %</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

