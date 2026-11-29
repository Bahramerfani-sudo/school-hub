import { HOLIDAY_LABEL } from './constants';
import { addDays, diffDays, parseISO, toISO, weekdayOf } from './dates';
import type { CalendarEvent, Holiday, ISODate } from './types';

/** Ostersonntag (anonymer gregorianischer Algorithmus). */
export function easterSunday(year: number): ISODate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return toISO(year, month, day);
}

export interface PublicHoliday {
  date: ISODate;
  name: string;
}

const phCache = new Map<number, PublicHoliday[]>();

/** Gesetzliche Feiertage in Mecklenburg-Vorpommern (FTG M-V § 2, Frauentag seit 2023). */
export function publicHolidaysMV(year: number): PublicHoliday[] {
  const cached = phCache.get(year);
  if (cached) return cached;
  const easter = easterSunday(year);
  const list: PublicHoliday[] = [
    { date: toISO(year, 1, 1), name: 'Neujahr' },
    ...(year >= 2023 ? [{ date: toISO(year, 3, 8), name: 'Internationaler Frauentag' }] : []),
    { date: addDays(easter, -2), name: 'Karfreitag' },
    { date: addDays(easter, 1), name: 'Ostermontag' },
    { date: toISO(year, 5, 1), name: 'Tag der Arbeit' },
    { date: addDays(easter, 39), name: 'Christi Himmelfahrt' },
    { date: addDays(easter, 50), name: 'Pfingstmontag' },
    { date: toISO(year, 10, 3), name: 'Tag der Deutschen Einheit' },
    { date: toISO(year, 10, 31), name: 'Reformationstag' },
    { date: toISO(year, 12, 25), name: '1. Weihnachtsfeiertag' },
    { date: toISO(year, 12, 26), name: '2. Weihnachtsfeiertag' },
  ].sort((a, b) => a.date.localeCompare(b.date));
  phCache.set(year, list);
  return list;
}

export function publicHolidayOn(date: ISODate): PublicHoliday | null {
  return publicHolidaysMV(parseISO(date).y).find((p) => p.date === date) ?? null;
}

export function publicHolidaysBetween(from: ISODate, to: ISODate): PublicHoliday[] {
  const out: PublicHoliday[] = [];
  for (let y = parseISO(from).y; y <= parseISO(to).y; y++) out.push(...publicHolidaysMV(y).filter((p) => p.date >= from && p.date <= to));
  return out;
}

export function holidayOn(date: ISODate, holidays: Holiday[]): Holiday | null {
  return holidays.find((h) => date >= h.start && date <= h.end) ?? null;
}

export function freeEventOn(date: ISODate, events: CalendarEvent[]): CalendarEvent | null {
  return events.find((e) => e.category === 'unterrichtsfrei' && date >= e.date && date <= (e.endDate ?? e.date)) ?? null;
}

export type DayKind = 'school' | 'weekend' | 'holiday' | 'publicHoliday' | 'free';

export interface DayInfo {
  date: ISODate;
  kind: DayKind;
  label: string | null;
  holiday?: Holiday | null;
}

/** Ist an diesem Tag regulärer Unterricht? (Wochenende, Ferien, Feiertage und freie Tage ausgeschlossen) */
export function dayInfo(date: ISODate, holidays: Holiday[], events: CalendarEvent[]): DayInfo {
  const hol = holidayOn(date, holidays);
  if (hol) return { date, kind: 'holiday', label: hol.name || HOLIDAY_LABEL[hol.type], holiday: hol };
  const ph = publicHolidayOn(date);
  if (ph) return { date, kind: 'publicHoliday', label: ph.name };
  const wd = weekdayOf(date);
  if (wd >= 6) return { date, kind: 'weekend', label: wd === 6 ? 'Samstag' : 'Sonntag' };
  const free = freeEventOn(date, events);
  if (free) return { date, kind: 'free', label: free.title };
  return { date, kind: 'school', label: null };
}

export function isSchoolDay(date: ISODate, holidays: Holiday[], events: CalendarEvent[]): boolean {
  return dayInfo(date, holidays, events).kind === 'school';
}

/** Anzahl Schultage im Intervall [from, toExclusive). */
export function countSchoolDays(from: ISODate, toExclusive: ISODate, holidays: Holiday[], events: CalendarEvent[]): number {
  let n = 0;
  for (let d = from; d < toExclusive; d = addDays(d, 1)) if (isSchoolDay(d, holidays, events)) n++;
  return n;
}

export function firstSchoolDayAfter(date: ISODate, holidays: Holiday[], events: CalendarEvent[], limit = 120): ISODate {
  let d = addDays(date, 1);
  for (let i = 0; i < limit && !isSchoolDay(d, holidays, events); i++) d = addDays(d, 1);
  return d;
}

export function nextSchoolDay(fromInclusive: ISODate, holidays: Holiday[], events: CalendarEvent[], limit = 120): ISODate | null {
  let d = fromInclusive;
  for (let i = 0; i < limit; i++) {
    if (isSchoolDay(d, holidays, events)) return d;
    d = addDays(d, 1);
  }
  return null;
}

const MAIN_TYPES = new Set(['herbst', 'weihnachten', 'winter', 'ostern', 'pfingsten', 'sommer']);

export function sortedHolidays(holidays: Holiday[]): Holiday[] {
  return [...holidays].sort((a, b) => a.start.localeCompare(b.start));
}

export function currentHoliday(today: ISODate, holidays: Holiday[]): Holiday | null {
  return holidayOn(today, holidays);
}

/** Nächste „richtige“ Ferien (ohne einzelne freie Tage), die nach heute beginnen. */
export function nextMainHoliday(today: ISODate, holidays: Holiday[]): Holiday | null {
  return sortedHolidays(holidays).find((h) => MAIN_TYPES.has(h.type) && h.start > today) ?? null;
}

export interface HolidayCountdown {
  holiday: Holiday;
  daysUntil: number;
  /** Schultage von heute (inklusive, falls Schultag) bis zum Ferienbeginn */
  schoolDays: number;
}

export function holidayCountdown(today: ISODate, holidays: Holiday[], events: CalendarEvent[]): HolidayCountdown | null {
  const next = nextMainHoliday(today, holidays);
  if (!next) return null;
  return { holiday: next, daysUntil: diffDays(next.start, today), schoolDays: countSchoolDays(today, next.start, holidays, events) };
}

export function validateHoliday(h: Pick<Holiday, 'name' | 'start' | 'end'>, others: Holiday[], selfId?: string): string | null {
  if (!h.name.trim()) return 'Bitte einen Namen angeben.';
  if (!h.start || !h.end) return 'Bitte Beginn und Ende angeben.';
  if (h.end < h.start) return 'Der letzte Ferientag liegt vor dem ersten.';
  const overlap = others.find((o) => o.id !== selfId && h.start <= o.end && h.end >= o.start);
  if (overlap) return `Überschneidet sich mit „${overlap.name}“.`;
  return null;
}

/** Kalenderraster einer Monatsansicht (Wochen ab Montag). */
export function monthGrid(year: number, month: number): ISODate[][] {
  const first = toISO(year, month, 1);
  const start = addDays(first, 1 - weekdayOf(first));
  const weeks: ISODate[][] = [];
  let d = start;
  for (let w = 0; w < 6; w++) {
    const week: ISODate[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(d);
      d = addDays(d, 1);
    }
    weeks.push(week);
    if (parseISO(d).m !== month && w >= 3) break;
  }
  return weeks;
}

/** ISO-Kalenderwoche */
export function isoWeek(date: ISODate): number {
  const { y, m, d } = parseISO(date);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  return Math.ceil(((dt.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}
