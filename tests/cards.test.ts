import { describe, expect, it } from 'vitest';
import {
  activeAt,
  cardStatus,
  computeCardTimeline,
  daysSinceLastCard,
  longestCardFreeStreak,
  pendingHolidayDecisions,
  syncMeasures,
  validateRemoval,
} from '../src/domain/cards';
import { OFFICIAL_HOLIDAYS_MV } from '../src/domain/seed';
import type { CardRemoval, Holiday, MeasureRecord } from '../src/domain/types';
import { card } from './helpers';

const herbst = OFFICIAL_HOLIDAYS_MV.find((h) => h.id === 'he-2026') as Holiday;
const weihnachten = OFFICIAL_HOLIDAYS_MV.find((h) => h.id === 'we-2026') as Holiday;
const sommer = OFFICIAL_HOLIDAYS_MV.find((h) => h.id === 'so-2027') as Holiday;
const pfingsten = OFFICIAL_HOLIDAYS_MV.find((h) => h.id === 'pf-2027') as Holiday;

function removal(holiday: Holiday, count: 0 | 1 | 2, date: string, over: Partial<CardRemoval> = {}): CardRemoval {
  return { id: `r-${holiday.id}-${date}`, holidayId: holiday.id, holidayType: holiday.type, holidayName: holiday.name, count, date, createdAt: `${date}T08:00:00Z`, ...over };
}

let mid = 0;
const makeId = () => `m${++mid}`;

describe('Kartenzählung', () => {
  it('Kartenstand null', () => {
    const t = computeCardTimeline([], []);
    expect(t.active).toBe(0);
    expect(t.total).toBe(0);
    const st = cardStatus(0);
    expect(st).toMatchObject({ currentLevel: null, nextLevel: 3, toNext: 3, tone: 'none' });
  });

  it('Maßnahmen exakt bei 3, 5, 8 und 10 Karten', () => {
    const cards = Array.from({ length: 12 }, (_, i) => card(`2026-09-${String(i + 1).padStart(2, '0')}`));
    const t = computeCardTimeline(cards, []);
    expect(t.active).toBe(12);
    expect(t.crossings.map((c) => c.level)).toEqual([3, 5, 8, 10]);
    expect(t.crossings.map((c) => c.date)).toEqual(['2026-09-03', '2026-09-05', '2026-09-08', '2026-09-10']);
    expect(cardStatus(2)).toMatchObject({ currentLevel: null, nextLevel: 3, toNext: 1 });
    expect(cardStatus(3)).toMatchObject({ currentLevel: 3, nextLevel: 5, toNext: 2 });
    expect(cardStatus(5)).toMatchObject({ currentLevel: 5, nextLevel: 8, toNext: 3 });
    expect(cardStatus(8)).toMatchObject({ currentLevel: 8, nextLevel: 10, toNext: 2 });
    expect(cardStatus(10)).toMatchObject({ currentLevel: 10, nextLevel: null, toNext: null, tone: 'max' });
  });

  it('mehr als 10 Karten: keine zusätzlichen Maßnahmen', () => {
    const st = cardStatus(13);
    expect(st.currentLevel).toBe(10);
    expect(st.nextLevel).toBeNull();
    expect(st.progress).toBe(1);
  });
});

describe('Ferienbedingte Kartenentfernung', () => {
  it('Beispiel aus der Vorgabe: 4 Karten, 2 entfernt → 2 aktiv; Historie bleibt erhalten', () => {
    const cards = [card('2026-09-01'), card('2026-09-10'), card('2026-09-20'), card('2026-10-01')];
    const t = computeCardTimeline(cards, [removal(herbst, 2, '2026-10-26')]);
    expect(t.active).toBe(2);
    expect(t.total).toBe(4);
    expect(t.removed).toBe(2);
    expect([...t.removedBy.keys()]).toEqual([cards[0].id, cards[1].id]);
    const ev = t.events.find((e) => e.kind === 'removal');
    expect(ev).toMatchObject({ requested: 2, effective: 2, activeBefore: 4, activeAfter: 2 });
  });

  it('Kartenstand wird niemals negativ', () => {
    const t = computeCardTimeline([card('2026-09-01')], [removal(herbst, 2, '2026-10-26')]);
    expect(t.active).toBe(0);
    expect(t.removed).toBe(1);
    const z = computeCardTimeline([], [removal(herbst, 2, '2026-10-26')]);
    expect(z.active).toBe(0);
    expect(z.removed).toBe(0);
  });

  it('Entfernung gilt vor Karten desselben Tages', () => {
    const cards = [card('2026-09-01'), card('2026-10-26')];
    const t = computeCardTimeline(cards, [removal(herbst, 1, '2026-10-26')]);
    expect(t.active).toBe(1);
    expect(t.removedBy.get(cards[0].id)).toBeDefined();
    expect(t.removedBy.get(cards[1].id)).toBeUndefined();
  });

  it('rückgängig gemachte Entfernungen zählen nicht, bleiben aber dokumentiert', () => {
    const cards = [card('2026-09-01'), card('2026-09-02')];
    const r = removal(herbst, 2, '2026-10-26', { undoneAt: '2026-10-27T10:00:00Z' });
    expect(computeCardTimeline(cards, [r]).active).toBe(2);
    expect(validateRemoval({ holiday: herbst, count: 1, date: '2026-10-26' }, [r], '2026-11-29')).toBeNull();
  });

  it('dieselben Ferien können nicht zweimal berücksichtigt werden', () => {
    const r = removal(herbst, 1, '2026-10-26');
    expect(validateRemoval({ holiday: herbst, count: 1, date: '2026-10-27' }, [r], '2026-11-29')).toMatch(/bereits berücksichtigt/);
  });

  it('keine Rücksetzung nach Sommer- oder Pfingstferien, nicht vor Ferienende, nur 0–2 Karten', () => {
    expect(validateRemoval({ holiday: sommer, count: 1, date: '2027-08-16' }, [], '2027-09-01')).toMatch(/keine Kartenentfernung/);
    expect(validateRemoval({ holiday: pfingsten, count: 1, date: '2027-05-19' }, [], '2027-06-01')).toMatch(/keine Kartenentfernung/);
    expect(validateRemoval({ holiday: weihnachten, count: 1, date: '2027-01-04' }, [], '2026-12-28')).toMatch(/noch nicht vorbei/);
    expect(validateRemoval({ holiday: herbst, count: 3, date: '2026-10-26' }, [], '2026-11-29')).toMatch(/eine oder zwei/);
    expect(validateRemoval({ holiday: herbst, count: 2, date: '2026-10-20' }, [], '2026-11-29')).toMatch(/nach dem letzten Ferientag/);
  });

  it('fragt nach den Ferien nur bei aktiven Karten und nur einmal je Ferien', () => {
    const holidays = [herbst, weihnachten, sommer];
    const cards = [card('2026-09-01')];
    const p = pendingHolidayDecisions(holidays, [], cards, '2026-11-29');
    expect(p.map((x) => x.holiday.id)).toEqual([herbst.id]);
    expect(p[0].activeAtEnd).toBe(1);
    expect(pendingHolidayDecisions(holidays, [removal(herbst, 0, '2026-10-26')], cards, '2026-11-29')).toEqual([]);
    expect(pendingHolidayDecisions(holidays, [], [], '2026-11-29')).toEqual([]);
    expect(pendingHolidayDecisions(holidays, [], [card('2027-07-01')], '2027-09-01')).toEqual([]);
  });
});

describe('Maßnahmenstufen – idempotent', () => {
  it('erneutes Erreichen nach Kartenabbau erfordert Bestätigung', () => {
    const cards = [card('2026-09-01'), card('2026-09-02'), card('2026-09-03'), card('2026-11-02'), card('2026-11-03')];
    const t = computeCardTimeline(cards, [removal(herbst, 2, '2026-10-26')]);
    expect(t.active).toBe(3);
    expect(t.crossings.filter((c) => c.level === 3).map((c) => c.occurrence)).toEqual([1, 2]);
    const { creates } = syncMeasures(t.crossings, [], 'now', makeId);
    expect(creates).toHaveLength(2);
    expect(creates[0]).toMatchObject({ level: 3, occurrence: 1, decision: 'auto', status: 'offen' });
    expect(creates[1]).toMatchObject({ level: 3, occurrence: 2, decision: 'pending' });
  });

  it('mehrfaches Laden löst keine Stufe doppelt aus', () => {
    const cards = [card('2026-09-01'), card('2026-09-02'), card('2026-09-03')];
    const t = computeCardTimeline(cards, []);
    const first = syncMeasures(t.crossings, [], 'now', makeId);
    expect(first.creates).toHaveLength(1);
    const existing: MeasureRecord[] = first.creates;
    for (let i = 0; i < 5; i++) {
      const again = syncMeasures(computeCardTimeline(cards, []).crossings, existing, 'later', makeId);
      expect(again.creates).toHaveLength(0);
      expect(again.updates).toHaveLength(0);
    }
  });

  it('dokumentierte Maßnahmen verschwinden nicht aus der Historie', () => {
    const cards = [card('2026-09-01'), card('2026-09-02'), card('2026-09-03')];
    const created = syncMeasures(computeCardTimeline(cards, []).crossings, [], 'now', makeId).creates.map((m) => ({ ...m, status: 'abgeschlossen' as const }));
    const res = syncMeasures(computeCardTimeline(cards.slice(0, 2), []).crossings, created, 'later', makeId);
    expect(res.creates).toHaveLength(0);
    expect(res.updates).toHaveLength(1);
    expect(res.updates[0]).toMatchObject({ stale: true, status: 'abgeschlossen' });
  });
});

describe('Kartenstatistik', () => {
  it('Zeit seit letzter Karte und längster kartenfreier Zeitraum', () => {
    const cards = [card('2026-09-01'), card('2026-09-11'), card('2026-11-01')];
    expect(daysSinceLastCard(cards, '2026-11-29', '2026-08-24')).toEqual({ days: 28, hasCards: true });
    expect(daysSinceLastCard([], '2026-11-29', '2026-11-19')).toEqual({ days: 10, hasCards: false });
    const streak = longestCardFreeStreak(cards, '2026-11-29', '2026-08-24');
    expect(streak.days).toBe(50);
    expect(streak.from).toBe('2026-09-12');
    expect(streak.to).toBe('2026-10-31');
    const t = computeCardTimeline(cards, []);
    expect(activeAt(t, '2026-09-30')).toBe(2);
  });
});
