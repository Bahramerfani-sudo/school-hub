import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { formatAverage, formatGradeValue, gradeTone, type GradeTone } from '../../domain/grades';
import type { Subject } from '../../domain/types';
import { cn } from '../../lib/cn';
import { Icon } from './icons';
import { ScrollX } from './primitives';

export const TONE_VAR: Record<GradeTone, string> = {
  excellent: 'var(--c-grade-1)',
  good: 'var(--c-grade-2)',
  ok: 'var(--c-grade-3)',
  weak: 'var(--c-grade-4)',
  poor: 'var(--c-grade-5)',
};

export function toneColor(value: number | null | undefined): string {
  const t = gradeTone(value);
  return t ? TONE_VAR[t] : 'var(--c-ink-3)';
}

/** Note als Plakette: Tönung zeigt die Leistung, die Zahl bleibt in Textfarbe (gut lesbar). */
export function GradeBadge({ value, raw, size = 'md', className, title }: { value: number; raw?: string; size?: 'sm' | 'md' | 'lg'; className?: string; title?: string }) {
  const color = toneColor(value);
  const dims = size === 'sm' ? 'h-6 min-w-6 px-1.5 text-[12.5px] rounded-md' : size === 'lg' ? 'h-11 min-w-11 px-2.5 text-[18px] rounded-xl' : 'h-8 min-w-8 px-2 text-[14px] rounded-lg';
  return (
    <span
      title={title}
      className={cn('inline-flex shrink-0 items-center justify-center font-bold tnum text-ink', dims, className)}
      style={{ background: `color-mix(in oklab, ${color} 17%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${color} 30%, transparent)` }}
    >
      {raw ?? formatGradeValue(value)}
    </span>
  );
}

/** Durchschnitt mit Farbpunkt (Farbe allein trägt keine Bedeutung – die Zahl steht immer daneben). */
export function AverageValue({ value, className, dot = true }: { value: number | null | undefined; className?: string; dot?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 font-semibold', className)}>
      {dot && value != null && <span className="size-2 shrink-0 rounded-full" style={{ background: toneColor(value) }} aria-hidden />}
      {formatAverage(value)}
    </span>
  );
}

export function SubjectDot({ color, className }: { color: string; className?: string }) {
  return <span className={cn('inline-block size-2.5 shrink-0 rounded-full', className)} style={{ background: color }} aria-hidden />;
}

export function SubjectIcon({ subject, size = 'md', className }: { subject: Pick<Subject, 'color' | 'icon'> | null | undefined; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const color = subject?.color ?? 'var(--c-ink-3)';
  const dims = size === 'sm' ? 'size-7 rounded-lg' : size === 'lg' ? 'size-11 rounded-2xl' : 'size-9 rounded-xl';
  const icon = size === 'sm' ? 'size-3.5' : size === 'lg' ? 'size-5' : 'size-[18px]';
  return (
    <span className={cn('inline-flex shrink-0 items-center justify-center', dims, className)} style={{ background: `color-mix(in oklab, ${color} 15%, transparent)`, color }} aria-hidden>
      <Icon name={subject?.icon ?? 'book'} className={icon} strokeWidth={2} />
    </span>
  );
}

export function SubjectName({ subject, className }: { subject: Pick<Subject, 'color' | 'name'> | null | undefined; className?: string }) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2', className)}>
      <SubjectDot color={subject?.color ?? 'var(--c-ink-3)'} />
      <span className="truncate">{subject?.name ?? 'Ohne Fach'}</span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Sortierbare Tabelle
// ---------------------------------------------------------------------------

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number | null;
  className?: string;
  headerClassName?: string;
  align?: 'left' | 'right' | 'center';
}

export function SortableTable<T>({
  rows,
  columns,
  rowKey,
  initialSort,
  onRowClick,
  pageSize = 50,
  empty,
  caption,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  initialSort?: { key: string; dir: 'asc' | 'desc' };
  onRowClick?: (row: T) => void;
  pageSize?: number;
  empty?: ReactNode;
  caption?: string;
}) {
  const [sort, setSort] = useState(initialSort ?? null);
  const [limit, setLimit] = useState(pageSize);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return rows;
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = col.sortValue!(a);
      const vb = col.sortValue!(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return (typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'de')) * dir;
    });
  }, [rows, columns, sort]);

  if (!rows.length) return <>{empty}</>;
  const visible = sorted.slice(0, limit);

  return (
    <div className="min-w-0">
      <ScrollX label={caption ?? 'Tabelle'} className="scrollbar-thin">
        <table className="w-full min-w-[560px] border-separate border-spacing-0 text-[14px]">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr>
              {columns.map((c) => {
                const active = sort?.key === c.key;
                const SortIcon = !active ? ArrowUpDown : sort?.dir === 'asc' ? ArrowUp : ArrowDown;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (sort?.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={cn('sticky top-0 border-b border-line bg-surface px-3 py-2.5 text-[12.5px] font-semibold text-ink-3', c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left', c.headerClassName)}
                  >
                    {c.sortValue ? (
                      <button
                        type="button"
                        onClick={() => setSort((s) => (s?.key === c.key ? { key: c.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: 'asc' }))}
                        className={cn('inline-flex items-center gap-1 rounded-md hover:text-ink', active && 'text-ink')}
                      >
                        {c.header}
                        <SortIcon className={cn('size-3.5', !active && 'opacity-40')} aria-hidden />
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? (e) => (e.key === 'Enter' ? onRowClick(row) : undefined) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                className={cn('group', onRowClick && 'cursor-pointer outline-none hover:bg-raised focus-visible:bg-accent-soft')}
              >
                {columns.map((c) => (
                  <td key={c.key} className={cn('border-b border-line px-3 py-2.5 align-middle', c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left', c.className)}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollX>
      {sorted.length > limit && (
        <div className="flex justify-center pt-3">
          <button type="button" onClick={() => setLimit((l) => l + pageSize)} className="rounded-lg px-3 py-1.5 text-[13px] font-semibold text-accent hover:bg-accent-soft">
            {Math.min(pageSize, sorted.length - limit)} weitere anzeigen ({sorted.length - limit} verbleibend)
          </button>
        </div>
      )}
    </div>
  );
}
