import { describe, expect, it } from 'vitest';
import { buildExport, gradesCsv, validateImport } from '../src/domain/importExport';
import { createDemoData } from '../src/domain/demo';
import { createInitialData } from '../src/domain/seed';
import { computeCardTimeline, cardStatus } from '../src/domain/cards';
import { computeSubjectStats, overallAverage } from '../src/domain/grades';
import { goalProgress, earnedAchievements, type GoalContext } from '../src/domain/goals';
import { generateInsights, type InsightInput } from '../src/domain/insights';
import { buildDataIndex, searchItems } from '../src/domain/search';
import { jokerState } from '../src/domain/jokers';
import type { Goal } from '../src/domain/types';
import { grade, grading, subjects } from './helpers';

const TODAY = '2026-11-29';
const NOW = '2026-11-29T10:00:00.000Z';

describe('Import & Export', () => {
  it('Rundreise Export → Import erhält alle Daten', () => {
    const data = createDemoData(TODAY, NOW);
    const text = JSON.stringify(buildExport(data, 'real', NOW));
    const res = validateImport(text, TODAY);
    expect(res.errors).toEqual([]);
    expect(res.ok).toBe(true);
    expect(res.data!.grades).toEqual(data.grades);
    expect(res.data!.settings.groups).toEqual(data.settings.groups);
    expect(res.summary.grades).toBe(data.grades.length);
  });

  it('lehnt fehlerhafte Dateien ab, ohne etwas zu verändern', () => {
    expect(validateImport('{kaputt', TODAY).errors[0]).toMatch(/kein gültiges JSON/);
    expect(validateImport(JSON.stringify({ app: 'andere-app' }), TODAY).errors[0]).toMatch(/keine School-Hub-Sicherung/);
    expect(validateImport(JSON.stringify({ app: 'school-hub', version: 999, data: {} }), TODAY).errors[0]).toMatch(/neueren/);
    const base = buildExport(createInitialData(TODAY, NOW), 'real', NOW);
    const badGrade = structuredClone(base);
    badGrade.data.grades.push({ ...grade('de', 7), id: 'x1' });
    expect(validateImport(JSON.stringify(badGrade), TODAY).errors.join()).toMatch(/außerhalb von 1–6/);
    const missing = structuredClone(base) as unknown as { data: { grades: unknown[] } };
    missing.data.grades.push({ id: 'x2', subjectId: 'de' });
    expect(validateImport(JSON.stringify(missing), TODAY).errors.join()).toMatch(/Feld „value“/);
    const orphan = structuredClone(base);
    orphan.data.grades.push({ ...grade('unbekannt', 2), id: 'x3' });
    expect(validateImport(JSON.stringify(orphan), TODAY).errors.join()).toMatch(/unbekanntes Fach/);
    const dup = structuredClone(base);
    dup.data.subjects.push({ ...dup.data.subjects[0] });
    expect(validateImport(JSON.stringify(dup), TODAY).errors.join()).toMatch(/doppelte ID/);
    const badEnum = structuredClone(base);
    badEnum.data.cards.push({ id: 'k', date: TODAY, reason: 'x', category: 'erfunden' as never, termId: 't', createdAt: NOW, updatedAt: NOW });
    expect(validateImport(JSON.stringify(badEnum), TODAY).errors.join()).toMatch(/Unbekannter Wert/);
    const notList = structuredClone(base) as unknown as { data: Record<string, unknown> };
    notList.data.grades = 'nein';
    expect(validateImport(JSON.stringify(notList), TODAY).ok).toBe(false);
  });

  it('CSV mit BOM, Semikolon und Dezimalkomma', () => {
    const data = createInitialData(TODAY, NOW);
    data.grades.push({ ...grade('de', 2.25, { title: 'Test; mit Semikolon' }), raw: '2-' });
    const csv = gradesCsv(data);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('Datum;Fach;Note;Notenwert');
    expect(csv).toContain('Deutsch;2-;2,25');
    expect(csv).toContain('"Test; mit Semikolon"');
  });
});

describe('Ziele & Auszeichnungen', () => {
  const ctx = (over: Partial<GoalContext> = {}): GoalContext => ({
    overall: { term: 2.4, year: 2.4, all: 2.4 },
    subjectAverage: () => 1.8,
    subjectName: () => 'Mathematik',
    daysWithoutCard: 12,
    homeworkWeek: { total: 4, done: 3 },
    exams: [],
    nextExam: null,
    goodStreak: 2,
    goodThreshold: 2.5,
    ...over,
  });
  const goal = (over: Partial<Goal>): Goal => ({ id: 'g', title: 'Ziel', kind: 'overall_average', archived: false, createdAt: '', updatedAt: '', ...over });

  it('Durchschnittsziele mit Ausgangswert', () => {
    const p = goalProgress(goal({ target: 2.0, baseline: 2.8 }), ctx());
    expect(p.achieved).toBe(false);
    expect(p.ratio).toBeCloseTo(0.5, 12);
    expect(p.hint).toBe('Noch 0,40 bis zum Ziel.');
    expect(goalProgress(goal({ target: 2.5 }), ctx()).achieved).toBe(true);
    expect(goalProgress(goal({ kind: 'subject_average', subjectId: 'ma', target: 1.5 }), ctx()).achieved).toBe(false);
  });

  it('Tage ohne Karte, Hausaufgaben, Serien', () => {
    expect(goalProgress(goal({ kind: 'no_cards', target: 30 }), ctx()).ratio).toBeCloseTo(0.4, 12);
    expect(goalProgress(goal({ kind: 'no_cards', target: 30 }), ctx({ daysWithoutCard: 31 })).achieved).toBe(true);
    expect(goalProgress(goal({ kind: 'homework_week' }), ctx()).ratio).toBe(0.75);
    expect(goalProgress(goal({ kind: 'homework_week' }), ctx({ homeworkWeek: { total: 0, done: 0 } })).achieved).toBe(false);
    expect(goalProgress(goal({ kind: 'good_streak', target: 5 }), ctx({ goodStreak: 5 })).achieved).toBe(true);
  });

  it('Auszeichnungen', () => {
    const earned = earnedAchievements({ gradeCount: 3, daysWithoutCard: 30, bestGoodStreak: 5, homework: { total: 2, done: 2, pending: 0 }, gradeGoalReached: false, preparedBeforeExam: false });
    expect(earned).toEqual(['first-grade', 'no-cards-30', 'good-streak-5', 'homework-all-done']);
  });
});

describe('Intelligente Auswertungen', () => {
  const base = (over: Partial<InsightInput> = {}): InsightInput => ({
    today: TODAY,
    stats: [],
    overall: null,
    overallTarget: null,
    homework: [],
    weekHomework: [],
    cards: cardStatus(0),
    daysSinceLastCard: { days: 0, hasCards: false },
    pendingHolidays: [],
    pendingMeasures: [],
    openMeasures: [],
    jokers: null,
    nextKA: null,
    nextTest: null,
    holiday: null,
    subjectName: () => 'Mathematik',
    ...over,
  });

  it('Abstand zur nächsten Maßnahmenstufe korrekt formuliert', () => {
    expect(generateInsights(base({ cards: cardStatus(1) })).find((i) => i.id === 'cards-next')?.text).toBe('Bis zur nächsten Maßnahmenstufe fehlen noch zwei gelbe Karten.');
    expect(generateInsights(base({ cards: cardStatus(2) })).find((i) => i.id === 'cards-next')?.text).toMatch(/fehlt noch eine gelbe Karte/);
    expect(generateInsights(base({ cards: cardStatus(10) })).find((i) => i.id === 'cards-next')).toBeUndefined();
  });

  it('Fachentwicklung nur bei tatsächlicher Veränderung', () => {
    const stats = computeSubjectStats(subjects(), [grade('ma', 3, { date: '2026-11-20' }), grade('ma', 2, { date: '2026-11-25' })], grading());
    const ins = generateInsights(base({ stats }));
    expect(ins.find((i) => i.id === 'trend-ma')?.text).toBe('Dein Durchschnitt in Mathematik hat sich durch die letzte Note von 3,00 auf 2,50 verbessert.');
  });

  it('Joker, Prüfung in drei Tagen und Zielwert', () => {
    const jokers = jokerState('t1', [{ id: 'j', type: 'klassenarbeit', termId: 't1', subjectId: 'ma', title: 'x', originalDate: TODAY, usedAt: TODAY, createdAt: '', updatedAt: '' }]);
    const exam = { id: 'e', subjectId: 'ma', type: 'klassenarbeit' as const, date: '2026-12-02', title: 'KA', checklist: [], createdAt: '', updatedAt: '' };
    const ins = generateInsights(base({ jokers, nextKA: { exam, date: '2026-12-02' }, overall: 2.1, overallTarget: 2.3 }));
    expect(ins.find((i) => i.id === 'joker-test')?.text).toBe('Dein Testjoker ist noch verfügbar.');
    expect(ins.find((i) => i.id === 'exam-e')?.text).toBe('Deine nächste Klassenarbeit (Mathematik) findet in drei Tagen statt.');
    expect(ins.find((i) => i.id === 'target-met')).toBeDefined();
  });

  it('Demo-Daten erzeugen konsistente Auswertungen', () => {
    const data = createDemoData(TODAY, NOW);
    const t = computeCardTimeline(data.cards, data.cardRemovals);
    expect(t.active).toBeGreaterThanOrEqual(0);
    const stats = computeSubjectStats(data.subjects, data.grades, data.settings.grading);
    const avg = overallAverage(stats, data.settings.grading)!;
    expect(avg).toBeGreaterThanOrEqual(1);
    expect(avg).toBeLessThanOrEqual(6);
  });
});

describe('Suche', () => {
  it('findet Fächer und Einträge mit Umlaut-Normalisierung', () => {
    const data = createDemoData(TODAY, NOW);
    const idx = buildDataIndex(data);
    expect(searchItems('franz', idx)[0]?.title).toBe('Französisch');
    expect(searchItems('mathe', idx).some((i) => i.kind === 'subject')).toBe(true);
    expect(searchItems('xyzxyz', idx)).toEqual([]);
  });
});
