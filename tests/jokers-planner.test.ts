import { describe, expect, it } from 'vitest';
import { jokerState, jokerStats, validateJokerUsage, type JokerInput } from '../src/domain/jokers';
import { examPhase, examProgress, homeworkStats, homeworkStatus, upcomingExams, validateExam, validateHomework } from '../src/domain/planner';
import { DEFAULT_TERMS } from '../src/domain/seed';
import type { Exam, Homework, JokerUsage } from '../src/domain/types';
import { grade } from './helpers';

const T1 = DEFAULT_TERMS[0].id;
const T2 = DEFAULT_TERMS[1].id;

function usage(over: Partial<JokerUsage> = {}): JokerUsage {
  return {
    id: `j-${Math.random()}`,
    type: 'klassenarbeit',
    termId: T1,
    subjectId: 'ma',
    title: 'KA 1',
    originalDate: '2026-11-10',
    usedAt: '2026-11-10',
    createdAt: 'x',
    updatedAt: 'x',
    ...over,
  };
}

function exam(over: Partial<Exam> = {}): Exam {
  return { id: `e-${Math.random()}`, subjectId: 'ma', type: 'klassenarbeit', date: '2026-12-01', title: 'KA', checklist: [], createdAt: 'x', updatedAt: 'x', ...over };
}

const input = (over: Partial<JokerInput> = {}): JokerInput => ({
  type: 'klassenarbeit',
  termId: T1,
  subjectId: 'ma',
  title: 'KA 2',
  originalDate: '2026-12-01',
  usedAt: '2026-12-01',
  ...over,
});

describe('Joker', () => {
  it('pro Halbjahr je ein Klassenarbeits- und ein Testjoker, getrennt verwaltet', () => {
    expect(jokerState(T1, [])).toMatchObject({ klassenarbeit: { available: true }, test: { available: true } });
    const st = jokerState(T1, [usage()]);
    expect(st.klassenarbeit.available).toBe(false);
    expect(st.test.available).toBe(true);
  });

  it('kein doppelter Einsatz im selben Halbjahr', () => {
    expect(validateJokerUsage(input(), [usage()], [], DEFAULT_TERMS).join()).toMatch(/bereits verwendet/);
    expect(validateJokerUsage(input({ type: 'test' }), [usage()], [], DEFAULT_TERMS)).toEqual([]);
  });

  it('neues Halbjahr = neue Joker, alte bleiben in der Historie', () => {
    const used = [usage()];
    expect(jokerState(T2, used).klassenarbeit.available).toBe(true);
    expect(validateJokerUsage(input({ termId: T2, originalDate: '2027-03-01', usedAt: '2027-03-01' }), used, [], DEFAULT_TERMS)).toEqual([]);
    expect(jokerStats(used, DEFAULT_TERMS, '2026-11-29').perTerm.find((p) => p.termId === T1)?.klassenarbeit).toBe(1);
  });

  it('Klassenarbeitsjoker nur für Klassenarbeiten, Testjoker nur für Tests', () => {
    const test = exam({ type: 'test' });
    expect(validateJokerUsage(input({ examId: test.id }), [], [test], DEFAULT_TERMS).join()).toMatch(/nur für eine Klassenarbeit/);
    const ka = exam();
    expect(validateJokerUsage(input({ type: 'test', examId: ka.id }), [], [ka], DEFAULT_TERMS).join()).toMatch(/nur für einen Test/);
    expect(validateJokerUsage(input({ examId: ka.id }), [], [ka], DEFAULT_TERMS)).toEqual([]);
  });

  it('Korrektur: zurückgenommener Joker ist wieder verfügbar', () => {
    const revoked = usage({ revokedAt: '2026-11-11T10:00:00Z' });
    expect(jokerState(T1, [revoked]).klassenarbeit.available).toBe(true);
    expect(validateJokerUsage(input(), [revoked], [], DEFAULT_TERMS)).toEqual([]);
  });

  it('Nachschreibtermin muss nach dem ursprünglichen Termin liegen', () => {
    expect(validateJokerUsage(input({ makeupDate: '2026-11-30' }), [], [], DEFAULT_TERMS).join()).toMatch(/Nachschreibtermin/);
    expect(validateJokerUsage(input({ makeupDate: '2026-12-08' }), [], [], DEFAULT_TERMS)).toEqual([]);
    const stats = jokerStats([usage({ makeupDate: '2026-12-08' })], DEFAULT_TERMS, '2026-11-29');
    expect(stats.upcomingMakeups).toHaveLength(1);
  });
});

describe('Hausaufgaben', () => {
  const hw = (over: Partial<Homework>): Homework => ({
    id: `h-${Math.random()}`,
    subjectId: 'de',
    title: 'HA',
    dueDate: '2026-11-30',
    priority: 'mittel',
    status: 'offen',
    createdAt: 'x',
    updatedAt: 'x',
    ...over,
  });
  it('überfällig wird automatisch bestimmt', () => {
    expect(homeworkStatus(hw({ dueDate: '2026-11-28' }), '2026-11-29')).toBe('ueberfaellig');
    expect(homeworkStatus(hw({ dueDate: '2026-11-28', status: 'erledigt' }), '2026-11-29')).toBe('erledigt');
    expect(homeworkStatus(hw({ dueDate: '2026-11-29' }), '2026-11-29')).toBe('offen');
  });
  it('Statistik und Erledigungsquote', () => {
    const list = [hw({ status: 'erledigt', dueDate: '2026-11-20', completedAt: '2026-11-19T10:00:00Z' }), hw({ status: 'erledigt', dueDate: '2026-11-20', completedAt: '2026-11-22T10:00:00Z' }), hw({ dueDate: '2026-11-01' }), hw({ status: 'in_bearbeitung' })];
    const st = homeworkStats(list, '2026-11-29');
    expect(st).toMatchObject({ total: 4, done: 2, overdue: 1, inProgress: 1, open: 0, completionRate: 0.5, onTimeRate: 0.5 });
    expect(homeworkStats([], '2026-11-29').completionRate).toBeNull();
  });
  it('Validierung', () => {
    expect(validateHomework({ title: '', dueDate: 'x' })).toHaveLength(3);
    expect(validateHomework({ title: 'A', subjectId: 'de', dueDate: '2026-12-01' })).toEqual([]);
  });
});

describe('Prüfungen', () => {
  it('Lernfortschritt aus Checkliste oder manuell', () => {
    expect(examProgress(exam({ checklist: [{ id: '1', text: 'a', done: true }, { id: '2', text: 'b', done: false }] }))).toBe(0.5);
    expect(examProgress(exam({ manualProgress: 40 }))).toBe(0.4);
    expect(examProgress(exam())).toBe(0);
  });
  it('Phasen, verknüpfte Note und Joker', () => {
    const e = exam({ date: '2026-11-20' });
    expect(examPhase(e, '2026-11-29', [], [])).toBe('vorbei');
    expect(examPhase(e, '2026-11-29', [grade('ma', 2, { examId: e.id })], [])).toBe('benotet');
    expect(examPhase(e, '2026-11-29', [], [usage({ examId: e.id, makeupDate: '2026-12-05' })])).toBe('nachschreiben');
    expect(examPhase(exam({ date: '2026-11-29' }), '2026-11-29', [], [])).toBe('heute');
  });
  it('nächste Prüfungen berücksichtigen Nachschreibtermine', () => {
    const e1 = exam({ date: '2026-11-20' });
    const e2 = exam({ date: '2026-12-10' });
    const list = upcomingExams([e1, e2], '2026-11-29', [usage({ examId: e1.id, makeupDate: '2026-12-02' })], []);
    expect(list.map((x) => x.date)).toEqual(['2026-12-02', '2026-12-10']);
  });
  it('Validierung', () => {
    expect(validateExam({ subjectId: 'ma', type: 'test', date: '2026-12-01', title: 'T', makeupDate: '2026-11-30' }).join()).toMatch(/Nachschreibtermin/);
    expect(validateExam({ subjectId: 'ma', type: 'test', date: '2026-12-01', title: 'T' })).toEqual([]);
  });
});
