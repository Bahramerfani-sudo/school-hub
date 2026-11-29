import { endOfMonth, endOfWeek, formatDate, startOfMonth, startOfWeek } from './dates';
import { termLabel, termsOfYear } from './grades';
import type { ISODate, Term } from './types';

export type RangeKey = 'week' | 'month' | 'term' | 'year' | 'all' | 'custom';

export interface DateRange {
  key: RangeKey;
  from: ISODate;
  to: ISODate;
  label: string;
}

export const RANGE_OPTIONS: { id: RangeKey; label: string }[] = [
  { id: 'week', label: 'Diese Woche' },
  { id: 'month', label: 'Dieser Monat' },
  { id: 'term', label: 'Dieses Halbjahr' },
  { id: 'year', label: 'Dieses Schuljahr' },
  { id: 'all', label: 'Gesamter Zeitraum' },
  { id: 'custom', label: 'Benutzerdefiniert' },
];

export const ALL_FROM = '0000-01-01';
export const ALL_TO = '9999-12-31';

export function rangeFor(key: RangeKey, today: ISODate, terms: Term[], currentTerm: Term | null, custom?: { from: ISODate; to: ISODate }): DateRange {
  switch (key) {
    case 'week':
      return { key, from: startOfWeek(today), to: endOfWeek(today), label: `${formatDate(startOfWeek(today))} – ${formatDate(endOfWeek(today))}` };
    case 'month':
      return { key, from: startOfMonth(today), to: endOfMonth(today), label: formatDate(today, 'monthYear') };
    case 'term':
      if (currentTerm) return { key, from: currentTerm.start, to: currentTerm.end, label: termLabel(currentTerm) };
      return { key, from: ALL_FROM, to: ALL_TO, label: 'Kein Halbjahr festgelegt' };
    case 'year': {
      const yt = currentTerm ? termsOfYear(terms, currentTerm.schoolYear) : [];
      if (yt.length) {
        const from = yt.reduce((m, t) => (t.start < m ? t.start : m), yt[0].start);
        const to = yt.reduce((m, t) => (t.end > m ? t.end : m), yt[0].end);
        return { key, from, to, label: `Schuljahr ${currentTerm?.schoolYear}` };
      }
      return { key, from: ALL_FROM, to: ALL_TO, label: 'Kein Schuljahr festgelegt' };
    }
    case 'custom': {
      const from = custom?.from || ALL_FROM;
      const to = custom?.to || ALL_TO;
      const [a, b] = from <= to ? [from, to] : [to, from];
      return { key, from: a, to: b, label: `${a === ALL_FROM ? 'Anfang' : formatDate(a)} – ${b === ALL_TO ? 'heute' : formatDate(b)}` };
    }
    default:
      return { key: 'all', from: ALL_FROM, to: ALL_TO, label: 'Gesamter Zeitraum' };
  }
}

export function inRange(date: ISODate | null | undefined, r: { from: ISODate; to: ISODate }): boolean {
  return !!date && date >= r.from && date <= r.to;
}
