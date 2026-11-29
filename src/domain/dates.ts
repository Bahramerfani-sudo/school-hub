import type { HHMM, ISODate } from './types';

/** Alle Zeitberechnungen erfolgen in dieser Zeitzone – unabhängig von der Geräteeinstellung. */
export const TZ = 'Europe/Berlin';
const DAY_MS = 86_400_000;

const partsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export interface ZonedParts {
  date: ISODate;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 1 = Montag … 7 = Sonntag */
  weekday: number;
  /** Minuten seit Mitternacht (Berliner Ortszeit) */
  minutes: number;
}

/** Zerlegt einen Zeitpunkt in Berliner Ortszeit. */
export function zonedParts(instant: number | Date = Date.now()): ZonedParts {
  const map: Record<string, string> = {};
  for (const p of partsFormatter.formatToParts(instant)) map[p.type] = p.value;
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  let hour = Number(map.hour);
  if (hour === 24) hour = 0;
  const minute = Number(map.minute);
  const second = Number(map.second);
  const date = toISO(year, month, day);
  return { date, year, month, day, hour, minute, second, weekday: weekdayOf(date), minutes: hour * 60 + minute };
}

/** Offset von Europe/Berlin gegenüber UTC in Minuten zu einem Zeitpunkt (+60 Winterzeit, +120 Sommerzeit). */
export function berlinOffsetMinutes(epoch: number): number {
  const p = zonedParts(epoch);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(epoch / 1000) * 1000) / 60_000);
}

/** Wandelt eine Berliner Ortszeit (Datum + Uhrzeit) in einen UTC-Zeitpunkt (ms) um – DST-sicher. */
export function berlinToEpoch(date: ISODate, time: HHMM = '00:00'): number {
  const { y, m, d } = parseISO(date);
  const [hh, mm] = time.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  const off1 = berlinOffsetMinutes(wall);
  let ts = wall - off1 * 60_000;
  const off2 = berlinOffsetMinutes(ts);
  if (off2 !== off1) ts = wall - off2 * 60_000;
  return ts;
}

export function todayISO(now: number = Date.now()): ISODate {
  return zonedParts(now).date;
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toISO(y: number, m: number, d: number): ISODate {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

export function parseISO(date: ISODate): { y: number; m: number; d: number } {
  const [y, m, d] = date.split('-').map(Number);
  return { y, m, d };
}

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export function isValidISODate(value: unknown): value is ISODate {
  if (typeof value !== 'string') return false;
  const m = ISO_RE.exec(value);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1) return false;
  return d <= daysInMonth(y, mo);
}

const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
export function isValidHHMM(value: unknown): value is HHMM {
  return typeof value === 'string' && HHMM_RE.test(value);
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function utc(date: ISODate): number {
  const { y, m, d } = parseISO(date);
  return Date.UTC(y, m - 1, d);
}

function fromUtc(ms: number): ISODate {
  const dt = new Date(ms);
  return toISO(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function addDays(date: ISODate, days: number): ISODate {
  return fromUtc(utc(date) + days * DAY_MS);
}

/** Anzahl Kalendertage von b nach a (a − b). */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((utc(a) - utc(b)) / DAY_MS);
}

/** 1 = Montag … 7 = Sonntag */
export function weekdayOf(date: ISODate): number {
  const wd = new Date(utc(date)).getUTCDay();
  return wd === 0 ? 7 : wd;
}

export function startOfWeek(date: ISODate): ISODate {
  return addDays(date, 1 - weekdayOf(date));
}

export function endOfWeek(date: ISODate): ISODate {
  return addDays(startOfWeek(date), 6);
}

export function startOfMonth(date: ISODate): ISODate {
  const { y, m } = parseISO(date);
  return toISO(y, m, 1);
}

export function endOfMonth(date: ISODate): ISODate {
  const { y, m } = parseISO(date);
  return toISO(y, m, daysInMonth(y, m));
}

export function addMonths(date: ISODate, months: number): ISODate {
  const { y, m, d } = parseISO(date);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return toISO(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

export function monthKey(date: ISODate): string {
  return date.slice(0, 7);
}

export function isBetween(date: ISODate, from: ISODate, to: ISODate): boolean {
  return date >= from && date <= to;
}

export function maxDate(a: ISODate, b: ISODate): ISODate {
  return a > b ? a : b;
}

export function minDate(a: ISODate, b: ISODate): ISODate {
  return a < b ? a : b;
}

/** Alle Tage im Intervall [from, to] (inklusive). */
export function eachDay(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function minutesOf(time: HHMM): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function hhmmFromMinutes(total: number): HHMM {
  const t = ((total % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(t / 60))}:${pad2(t % 60)}`;
}

// ---------- Formatierung (deutsch) ----------

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function dateFmt(key: string, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  let f = fmtCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat('de-DE', { ...opts, timeZone: 'UTC' });
    fmtCache.set(key, f);
  }
  return f;
}

export type DateStyle = 'short' | 'medium' | 'long' | 'dayMonth' | 'weekdayShort' | 'weekdayLong' | 'monthYear' | 'dayMonthLong' | 'weekdayDay';

export function formatDate(date: ISODate | null | undefined, style: DateStyle = 'short'): string {
  if (!date || !isValidISODate(date)) return '–';
  const ms = utc(date);
  switch (style) {
    case 'short':
      return dateFmt('short', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(ms);
    case 'medium':
      return dateFmt('medium', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(ms);
    case 'long':
      return dateFmt('long', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(ms);
    case 'dayMonth':
      return dateFmt('dayMonth', { day: 'numeric', month: 'short' }).format(ms);
    case 'dayMonthLong':
      return dateFmt('dayMonthLong', { day: 'numeric', month: 'long' }).format(ms);
    case 'weekdayShort':
      return dateFmt('wds', { weekday: 'short' }).format(ms).replace('.', '');
    case 'weekdayLong':
      return dateFmt('wdl', { weekday: 'long' }).format(ms);
    case 'weekdayDay':
      return dateFmt('wdd', { weekday: 'short', day: 'numeric', month: 'numeric' }).format(ms);
    case 'monthYear':
      return dateFmt('my', { month: 'long', year: 'numeric' }).format(ms);
  }
}

export function formatMonthKey(key: string, long = false): string {
  return formatDate(`${key}-01`, long ? 'monthYear' : 'dayMonth').replace(/^1\.\s*/, '');
}

export function formatMonthShort(key: string): string {
  const ms = utc(`${key}-01`);
  return dateFmt('mshort', { month: 'short', year: '2-digit' }).format(ms);
}

const timeFmt = new Intl.DateTimeFormat('de-DE', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const timeSecFmt = new Intl.DateTimeFormat('de-DE', {
  timeZone: TZ,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export function formatClock(epoch: number, withSeconds = false): string {
  return (withSeconds ? timeSecFmt : timeFmt).format(epoch);
}

export const WEEKDAY_NAMES = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const WEEKDAY_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

export function weekdayName(weekday: number, short = false): string {
  return (short ? WEEKDAY_SHORT : WEEKDAY_NAMES)[(weekday - 1 + 7) % 7];
}

/** "Heute", "Morgen", "Gestern", "in 3 Tagen", "vor 2 Tagen" */
export function relativeDay(date: ISODate, today: ISODate): string {
  const diff = diffDays(date, today);
  if (diff === 0) return 'Heute';
  if (diff === 1) return 'Morgen';
  if (diff === -1) return 'Gestern';
  if (diff === 2) return 'Übermorgen';
  if (diff > 0) return `in ${diff} Tagen`;
  return `vor ${-diff} Tagen`;
}

/** Dauer in ms als kurzer deutscher Text: "2 Std. 5 Min.", "3 Tage 4 Std.", "45 Sek." */
export function formatDuration(ms: number, opts: { seconds?: boolean } = {}): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  if (days > 0) return hours > 0 ? `${days} ${days === 1 ? 'Tag' : 'Tage'} ${hours} Std.` : `${days} ${days === 1 ? 'Tag' : 'Tage'}`;
  if (hours > 0) return minutes > 0 ? `${hours} Std. ${minutes} Min.` : `${hours} Std.`;
  if (minutes > 0) return opts.seconds && minutes < 10 ? `${minutes} Min. ${seconds} Sek.` : `${minutes} Min.`;
  return `${seconds} Sek.`;
}

/** Countdown-Ziffern "HH:MM:SS" bzw. "Xd HH:MM:SS" */
export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const core = `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  return days > 0 ? `${days} T ${core}` : core;
}

const NUMBER_WORDS = ['null', 'eine', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
/** Kleine Zahlen als Wort ("zwei"), größere als Ziffer. */
export function numberWord(n: number, fem = true): string {
  if (Number.isInteger(n) && n >= 0 && n < NUMBER_WORDS.length) {
    if (n === 1) return fem ? 'eine' : 'ein';
    return NUMBER_WORDS[n];
  }
  return String(n);
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** Liefert das Datum (Berlin) aus einem ISO-Zeitstempel. */
export function isoTimestampToDate(ts: string): ISODate {
  return zonedParts(Date.parse(ts)).date;
}
