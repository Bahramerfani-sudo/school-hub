import { MEASURE_LEVELS, REMOVAL_HOLIDAY_TYPES } from './constants';
import { addDays, diffDays, monthKey } from './dates';
import type { CardRemoval, Holiday, ID, ISODate, MeasureLevel, MeasureRecord, Term, YellowCard } from './types';

export type TimelineEvent =
  | { kind: 'card'; date: ISODate; card: YellowCard; activeBefore: number; activeAfter: number }
  | { kind: 'removal'; date: ISODate; removal: CardRemoval; requested: number; effective: number; activeBefore: number; activeAfter: number };

export interface Crossing {
  level: MeasureLevel;
  occurrence: number;
  date: ISODate;
  cardId: ID;
}

export interface CardTimeline {
  events: TimelineEvent[];
  active: number;
  total: number;
  /** tatsächlich entfernte Karten (nie mehr als vorhanden) */
  removed: number;
  /** Karte → Entfernung, durch die sie abgebaut wurde (älteste zuerst) */
  removedBy: Map<ID, ID>;
  crossings: Crossing[];
}

export function activeRemovals(removals: CardRemoval[]): CardRemoval[] {
  return removals.filter((r) => !r.undoneAt);
}

function compareCards(a: YellowCard, b: YellowCard): number {
  if (a.date !== b.date) return a.date.localeCompare(b.date);
  const ta = a.time ?? '';
  const tb = b.time ?? '';
  if (ta !== tb) return ta.localeCompare(tb);
  return a.createdAt.localeCompare(b.createdAt);
}

/**
 * Chronologische Berechnung des Kartenstands.
 * Entfernungen nach den Ferien gelten zu Beginn ihres Tages (vor Karten desselben Tages),
 * werden auf den vorhandenen Bestand begrenzt (nie negativ) und bauen die ältesten Karten zuerst ab.
 */
export function computeCardTimeline(cards: YellowCard[], removals: CardRemoval[]): CardTimeline {
  type Item = { date: ISODate; order: number; key: string; card?: YellowCard; removal?: CardRemoval };
  const items: Item[] = [];
  for (const c of cards) items.push({ date: c.date, order: 1, key: `${c.time ?? ''}|${c.createdAt}`, card: c });
  for (const r of activeRemovals(removals)) items.push({ date: r.date, order: 0, key: r.createdAt, removal: r });
  items.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.order !== b.order) return a.order - b.order;
    if (a.card && b.card) return compareCards(a.card, b.card);
    return a.key.localeCompare(b.key);
  });

  const events: TimelineEvent[] = [];
  const queue: ID[] = [];
  const removedBy = new Map<ID, ID>();
  const crossings: Crossing[] = [];
  const occ: Record<number, number> = {};
  let active = 0;
  let removed = 0;

  for (const it of items) {
    if (it.card) {
      const before = active;
      active += 1;
      queue.push(it.card.id);
      events.push({ kind: 'card', date: it.date, card: it.card, activeBefore: before, activeAfter: active });
      if ((MEASURE_LEVELS as number[]).includes(active)) {
        occ[active] = (occ[active] ?? 0) + 1;
        crossings.push({ level: active as MeasureLevel, occurrence: occ[active], date: it.date, cardId: it.card.id });
      }
    } else if (it.removal) {
      const before = active;
      const effective = Math.min(it.removal.count, active);
      for (let i = 0; i < effective; i++) {
        const id = queue.shift();
        if (id) removedBy.set(id, it.removal.id);
      }
      active = Math.max(0, active - effective);
      removed += effective;
      events.push({ kind: 'removal', date: it.date, removal: it.removal, requested: it.removal.count, effective, activeBefore: before, activeAfter: active });
    }
  }

  return { events, active, total: cards.length, removed, removedBy, crossings };
}

/** Aktiver Stand an einem Tag (inklusive aller Ereignisse dieses Tages). */
export function activeAt(timeline: CardTimeline, date: ISODate): number {
  let value = 0;
  for (const e of timeline.events) {
    if (e.date > date) break;
    value = e.activeAfter;
  }
  return value;
}

export type CardTone = 'none' | 'calm' | 'notice' | 'warn' | 'high' | 'max';

export interface CardStatus {
  active: number;
  currentLevel: MeasureLevel | null;
  nextLevel: MeasureLevel | null;
  toNext: number | null;
  tone: CardTone;
  /** Fortschritt 0–1 auf der Skala 0–10 */
  progress: number;
}

export function cardStatus(active: number): CardStatus {
  const a = Math.max(0, active);
  const reached = MEASURE_LEVELS.filter((l) => l <= a);
  const upcoming = MEASURE_LEVELS.filter((l) => l > a);
  const currentLevel = reached.length ? reached[reached.length - 1] : null;
  const nextLevel = upcoming.length ? upcoming[0] : null;
  let tone: CardTone = 'none';
  if (a >= 10) tone = 'max';
  else if (a >= 8) tone = 'high';
  else if (a >= 5) tone = 'warn';
  else if (a >= 3) tone = 'notice';
  else if (a >= 1) tone = 'calm';
  return { active: a, currentLevel, nextLevel, toNext: nextLevel != null ? nextLevel - a : null, tone, progress: Math.min(1, a / 10) };
}

// ---------------------------------------------------------------------------
// Ferien-Rücksetzung
// ---------------------------------------------------------------------------

export interface PendingHolidayDecision {
  holiday: Holiday;
  activeAtEnd: number;
  suggestedDate: ISODate;
}

export function isRemovalHoliday(h: Holiday): boolean {
  return REMOVAL_HOLIDAY_TYPES.includes(h.type);
}

/**
 * Ferien, nach denen noch keine Entscheidung dokumentiert wurde und zu deren Ende aktive Karten bestanden.
 * Sommer- und Pfingstferien sind ausgeschlossen (keine festgelegte Regel).
 */
export function pendingHolidayDecisions(
  holidays: Holiday[],
  removals: CardRemoval[],
  cards: YellowCard[],
  today: ISODate,
  firstSchoolDayAfter: (h: Holiday) => ISODate = (h) => addDays(h.end, 1),
): PendingHolidayDecision[] {
  const decided = new Set(activeRemovals(removals).map((r) => r.holidayId));
  const timeline = computeCardTimeline(cards, removals);
  return holidays
    .filter((h) => isRemovalHoliday(h) && h.end < today && !decided.has(h.id))
    .sort((a, b) => a.end.localeCompare(b.end))
    .map((holiday) => ({ holiday, activeAtEnd: activeAt(timeline, holiday.end), suggestedDate: firstSchoolDayAfter(holiday) }))
    .filter((p) => p.activeAtEnd > 0);
}

export interface RemovalInput {
  holiday: Holiday;
  count: number;
  date: ISODate;
}

export function validateRemoval(input: RemovalInput, removals: CardRemoval[], today: ISODate): string | null {
  if (!isRemovalHoliday(input.holiday)) {
    return 'Für diese Ferien ist keine Kartenentfernung festgelegt (nur nach Herbst-, Weihnachts-, Winter- und Osterferien).';
  }
  if (![0, 1, 2].includes(input.count)) return 'Es können nur eine oder zwei Karten entfernt werden.';
  if (input.holiday.end >= today) return 'Diese Ferien sind noch nicht vorbei.';
  if (input.date <= input.holiday.end) return 'Das Datum der Entfernung muss nach dem letzten Ferientag liegen.';
  if (activeRemovals(removals).some((r) => r.holidayId === input.holiday.id)) {
    return 'Diese Ferien wurden bereits berücksichtigt. Mache die bestehende Entscheidung rückgängig, um sie zu ändern.';
  }
  return null;
}

// ---------------------------------------------------------------------------
// Maßnahmen – idempotente Synchronisierung
// ---------------------------------------------------------------------------

export interface MeasureSyncResult {
  creates: MeasureRecord[];
  updates: MeasureRecord[];
}

/**
 * Gleicht Schwellenüberschreitungen mit gespeicherten Maßnahmen ab.
 * Idempotent: Mehrfaches Ausführen (z. B. bei jedem App-Start) erzeugt keine Duplikate.
 * Einträge, deren Auslöser verschwunden ist, bleiben als „stale“ in der Historie erhalten.
 */
export function syncMeasures(crossings: Crossing[], existing: MeasureRecord[], nowTs: string, makeId: () => string): MeasureSyncResult {
  const creates: MeasureRecord[] = [];
  const updates: MeasureRecord[] = [];
  for (const level of MEASURE_LEVELS) {
    const cs = crossings.filter((c) => c.level === level).sort((a, b) => a.occurrence - b.occurrence);
    const rs = existing.filter((r) => r.level === level).sort((a, b) => a.occurrence - b.occurrence);
    const n = Math.max(cs.length, rs.length);
    for (let i = 0; i < n; i++) {
      const c = cs[i];
      const r = rs[i];
      if (c && r) {
        if (r.reachedAt !== c.date || r.triggerCardId !== c.cardId || r.stale || r.occurrence !== i + 1) {
          updates.push({ ...r, reachedAt: c.date, triggerCardId: c.cardId, stale: false, occurrence: i + 1, updatedAt: nowTs });
        }
      } else if (c && !r) {
        creates.push({
          id: makeId(),
          level,
          occurrence: i + 1,
          reachedAt: c.date,
          triggerCardId: c.cardId,
          status: 'offen',
          decision: i === 0 ? 'auto' : 'pending',
          startedAt: null,
          completedAt: null,
          createdAt: nowTs,
          updatedAt: nowTs,
        });
      } else if (r && !c && !r.stale) {
        updates.push({ ...r, stale: true, updatedAt: nowTs });
      }
    }
  }
  return { creates, updates };
}

/** Maßnahme gilt (nicht verworfen, nicht veraltet, nicht unbestätigt). */
export function measureApplies(m: MeasureRecord): boolean {
  return !m.stale && (m.decision === 'auto' || m.decision === 'confirmed');
}

// ---------------------------------------------------------------------------
// Statistik
// ---------------------------------------------------------------------------

export function cardsPerMonth(cards: YellowCard[]): { month: string; count: number }[] {
  const map = new Map<string, number>();
  for (const c of cards) map.set(monthKey(c.date), (map.get(monthKey(c.date)) ?? 0) + 1);
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, count]) => ({ month, count }));
}

export function countBy<T>(items: T[], key: (t: T) => string | null | undefined): { key: string; count: number }[] {
  const map = new Map<string, number>();
  for (const it of items) {
    const k = key(it) ?? '—';
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return [...map.entries()].map(([k, count]) => ({ key: k, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

export function cardsPerTerm(cards: YellowCard[], terms: Term[]): { termId: ID; count: number }[] {
  return terms.map((t) => ({ termId: t.id, count: cards.filter((c) => c.termId === t.id).length }));
}

/** Tage seit der letzten Karte; ohne Karten: Tage seit Beginn der Aufzeichnung. */
export function daysSinceLastCard(cards: YellowCard[], today: ISODate, trackingStart: ISODate): { days: number; hasCards: boolean } {
  if (!cards.length) return { days: Math.max(0, diffDays(today, trackingStart)), hasCards: false };
  const last = cards.reduce((m, c) => (c.date > m ? c.date : m), cards[0].date);
  return { days: Math.max(0, diffDays(today, last)), hasCards: true };
}

/** Längster Zeitraum ohne Karte (in Tagen) innerhalb [start, today]. */
export function longestCardFreeStreak(cards: YellowCard[], today: ISODate, trackingStart: ISODate): { days: number; from: ISODate; to: ISODate } {
  const dates = [...new Set(cards.map((c) => c.date))].sort();
  const start = dates.length && dates[0] < trackingStart ? dates[0] : trackingStart;
  let best = { days: 0, from: start, to: start };
  let prev = start;
  let prevIsCard = false;
  for (const d of dates) {
    const gapStart = prevIsCard ? addDays(prev, 1) : prev;
    const gap = diffDays(d, gapStart);
    if (gap > best.days) best = { days: gap, from: gapStart, to: addDays(d, -1) };
    prev = d;
    prevIsCard = true;
  }
  const tailStart = prevIsCard ? addDays(prev, 1) : prev;
  const tail = diffDays(today, tailStart) + 1;
  if (tail > best.days) best = { days: Math.max(0, tail), from: tailStart, to: today };
  return best;
}

/** Verlauf des aktiven Kartenstands für Diagramme (ein Punkt je Ereignis-Tag). */
export function activeHistory(timeline: CardTimeline): { date: ISODate; active: number }[] {
  const byDate = new Map<ISODate, number>();
  for (const e of timeline.events) byDate.set(e.date, e.activeAfter);
  return [...byDate.entries()].map(([date, active]) => ({ date, active }));
}

/** Kumulierte Karten seit einem Startdatum, je Monat. */
export function cumulativeSince(cards: YellowCard[], start: ISODate, today: ISODate): { month: string; total: number }[] {
  const months: string[] = [];
  for (let m = monthKey(start); m <= monthKey(today); ) {
    months.push(m);
    const [y, mo] = m.split('-').map(Number);
    m = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
  }
  let total = 0;
  return months.map((month) => {
    total += cards.filter((c) => c.date >= start && monthKey(c.date) === month).length;
    return { month, total };
  });
}
