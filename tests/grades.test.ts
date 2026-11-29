import { describe, expect, it } from 'vitest';
import {
  averageForTypes,
  bestAndWeakestSubject,
  bestAndWorst,
  bestGoodStreak,
  computeSubjectStats,
  contextAverage,
  countNeeded,
  currentGoodStreak,
  effectiveWeight,
  floor2,
  formatAverage,
  gradeDistribution,
  nearestTerm,
  overallAverage,
  parseGradeInput,
  plainOverall,
  requiredGradeForOverall,
  requiredGradeForTarget,
  roundHalfUp,
  runningAverage,
  simulateStats,
  subjectInfluence,
  sumContext,
  termForDate,
  validatePoints,
  validateTerms,
  validateWeight,
  weightedMean,
  worstSufficientGrade,
  yearOverallAverage,
  yearSubjectAverage,
} from '../src/domain/grades';
import { DEFAULT_TERMS } from '../src/domain/seed';
import { grade, grading, subjects } from './helpers';

const PM_OFF = { plusMinus: { enabled: false, plus: 0.25, minus: 0.25 }, allowDecimals: true };
const PM_ON = { plusMinus: { enabled: true, plus: 0.25, minus: 0.25 }, allowDecimals: true };

describe('Noteneingabe', () => {
  it('akzeptiert ganze Noten 1–6', () => {
    for (const n of [1, 2, 3, 4, 5, 6]) expect(parseGradeInput(String(n), PM_OFF)).toEqual({ ok: true, value: n, raw: String(n) });
    expect(parseGradeInput(' 3 ', PM_OFF)).toMatchObject({ ok: true, value: 3 });
  });

  it('lehnt ungültige Eingaben ab', () => {
    for (const s of ['', '0', '7', 'abc', '2++', '-1', '1,999', '6,5', '0,9', '10']) expect(parseGradeInput(s, PM_ON).ok).toBe(false);
  });

  it('Plus/Minus nur wenn aktiviert, mit konfigurierbarer Umrechnung', () => {
    const off = parseGradeInput('2+', PM_OFF);
    expect(off.ok).toBe(false);
    if (!off.ok) expect(off.error).toMatch(/deaktiviert/);
    expect(parseGradeInput('2+', PM_ON)).toMatchObject({ ok: true, value: 1.75, raw: '2+' });
    expect(parseGradeInput('3-', PM_ON)).toMatchObject({ ok: true, value: 3.25 });
    expect(parseGradeInput('3−', PM_ON)).toMatchObject({ ok: true, value: 3.25 });
    expect(parseGradeInput('6+', PM_ON)).toMatchObject({ ok: true, value: 5.75 });
    expect(parseGradeInput('1-', PM_ON)).toMatchObject({ ok: true, value: 1.25 });
    expect(parseGradeInput('1+', PM_ON).ok).toBe(false);
    expect(parseGradeInput('6-', PM_ON).ok).toBe(false);
    const third = { plusMinus: { enabled: true, plus: 0.3, minus: 0.3 }, allowDecimals: false };
    expect(parseGradeInput('2+', third)).toMatchObject({ value: 1.7 });
    expect(parseGradeInput('2-', third)).toMatchObject({ value: 2.3 });
  });

  it('Dezimal- und Zwischennoten', () => {
    expect(parseGradeInput('2,5', PM_OFF)).toEqual({ ok: true, value: 2.5, raw: '2,5' });
    expect(parseGradeInput('2.25', PM_OFF)).toEqual({ ok: true, value: 2.25, raw: '2,25' });
    expect(parseGradeInput('2-3', PM_OFF)).toEqual({ ok: true, value: 2.5, raw: '2-3' });
    expect(parseGradeInput('2-4', PM_OFF).ok).toBe(false);
    expect(parseGradeInput('2,5', { ...PM_OFF, allowDecimals: false }).ok).toBe(false);
  });

  it('validiert Gewichtung und Punkte', () => {
    expect(validateWeight(1)).toBeNull();
    expect(validateWeight(0)).toBeNull();
    expect(validateWeight(-1)).toMatch(/negativ/);
    expect(validateWeight('x')).toMatch(/Zahl/);
    expect(validatePoints(18, 20)).toBeNull();
    expect(validatePoints(21, 20)).toMatch(/übersteigen/);
    expect(validatePoints(-1, 20)).toMatch(/negativ/);
    expect(validatePoints(5, 0)).toMatch(/größer als 0/);
  });
});

describe('Rundung & Darstellung', () => {
  it('rundet kaufmännisch ohne Gleitkomma-Fehler', () => {
    expect(roundHalfUp(1.005, 2)).toBe(1.01);
    expect(roundHalfUp(2.675, 2)).toBe(2.68);
    expect(roundHalfUp(2.125, 2)).toBe(2.13);
    expect(roundHalfUp(2 / 3 + 2, 2)).toBe(2.67);
    expect(roundHalfUp(1.994999, 2)).toBe(1.99);
  });
  it('zeigt zwei Nachkommastellen bzw. „–“', () => {
    expect(formatAverage(2)).toBe('2,00');
    expect(formatAverage(7 / 3)).toBe('2,33');
    expect(formatAverage(2.345)).toBe('2,35');
    expect(formatAverage(null)).toBe('–');
    expect(floor2(1.756)).toBe(1.75);
    expect(floor2(2)).toBe(2);
  });
});

describe('Durchschnitte', () => {
  const g = grading();

  it('gewichteter Durchschnitt = Σ(Note×Gewicht)/ΣGewicht, Gewicht 0 zählt nicht', () => {
    expect(weightedMean([{ value: 2, weight: 1 }, { value: 4, weight: 1 }])).toBe(3);
    expect(weightedMean([{ value: 1, weight: 2 }, { value: 4, weight: 1 }])).toBe(2);
    expect(weightedMean([{ value: 1, weight: 0 }, { value: 3, weight: 1 }])).toBe(3);
    expect(weightedMean([{ value: 1, weight: 0 }])).toBeNull();
    expect(weightedMean([])).toBeNull();
  });

  it('Gewichtung: Einzelnote > Fach > Leistungsart > 1', () => {
    const subj = { ...subjects()[0], typeWeights: { klassenarbeit: 3 } };
    const typeWeights = { ...g.typeWeights, klassenarbeit: 2, test: 1.5 };
    expect(effectiveWeight(grade('de', 2, { type: 'klassenarbeit', weight: 5 }), subj, typeWeights)).toBe(5);
    expect(effectiveWeight(grade('de', 2, { type: 'klassenarbeit' }), subj, typeWeights)).toBe(3);
    expect(effectiveWeight(grade('de', 2, { type: 'test' }), subj, typeWeights)).toBe(1.5);
    expect(effectiveWeight(grade('de', 2, { type: 'muendlich' }), subj, typeWeights)).toBe(1);
  });

  it('Fach ohne Noten zählt nicht als 0', () => {
    const stats = computeSubjectStats(subjects(), [grade('de', 2), grade('de', 3), grade('ma', 1)], g);
    const ph = stats.find((s) => s.subject.id === 'phy')!;
    expect(ph.average).toBeNull();
    expect(ph.count).toBe(0);
    expect(overallAverage(stats, g)).toBe(1.75);
    expect(overallAverage(stats, g, 'grades')).toBe(2);
    expect(plainOverall(stats)).toBe(2);
  });

  it('nicht belegte, archivierte und unbenotete Fächer fließen nicht ein', () => {
    const subs = subjects().map((s) => (s.id === 'ku' ? { ...s, archived: true } : s));
    const grades = [grade('de', 2), grade('lat', 6), grade('frz', 6), grade('ku', 6), grade('ilz', 6)];
    const stats = computeSubjectStats(subs, grades, g);
    expect(overallAverage(stats, g)).toBe(2);
    expect(overallAverage(stats, g, 'grades')).toBe(2);
  });

  it('gewichtete Fachdurchschnitte', () => {
    const stats = computeSubjectStats(subjects(), [grade('ma', 4, { type: 'klassenarbeit', weight: 2 }), grade('ma', 1)], g);
    expect(stats.find((s) => s.subject.id === 'ma')!.average).toBe(3);
  });

  it('rechnet intern ungerundet', () => {
    const grades = [grade('de', 2), grade('de', 2), grade('de', 3), grade('en', 2), grade('en', 2), grade('en', 3), grade('ma', 2), grade('ma', 3), grade('ma', 3)];
    const overall = overallAverage(computeSubjectStats(subjects(), grades, g), g)!;
    expect(overall).toBeCloseTo(22 / 9, 12);
    const roundedFirst = (2.33 + 2.33 + 2.67) / 3;
    expect(Math.abs(overall - roundedFirst)).toBeGreaterThan(1e-4);
    expect(formatAverage(overall)).toBe('2,44');
  });

  it('Durchschnitte nach Leistungsart, beste/schlechteste Note, Verteilung', () => {
    const grades = [
      grade('de', 2, { type: 'klassenarbeit' }),
      grade('ma', 4, { type: 'klassenarbeit' }),
      grade('de', 1, { type: 'test' }),
      grade('en', 3, { type: 'muendlich' }),
      grade('lat', 6, { type: 'klassenarbeit' }),
    ];
    const stats = computeSubjectStats(subjects(), grades, g);
    expect(averageForTypes(stats, ['klassenarbeit'], g)).toBe(3);
    expect(averageForTypes(stats, ['test'], g)).toBe(1);
    expect(averageForTypes(stats, ['muendlich'], g)).toBe(3);
    expect(averageForTypes(stats, ['vortrag'], g)).toBeNull();
    const { best, worst } = bestAndWorst(grades.slice(0, 4));
    expect(best?.value).toBe(1);
    expect(worst?.value).toBe(4);
    const subj = bestAndWeakestSubject(stats);
    expect(subj.best?.subject.id).toBe('de');
    expect(subj.weakest?.subject.id).toBe('ma');
    expect(gradeDistribution(grades.slice(0, 4)).map((d) => d.count)).toEqual([1, 1, 1, 1, 0, 0]);
  });

  it('Halbjahre und Jahresdurchschnitt (konfigurierbar)', () => {
    const t1 = DEFAULT_TERMS[0];
    const t2 = DEFAULT_TERMS[1];
    expect(termForDate(DEFAULT_TERMS, '2026-11-29')?.id).toBe(t1.id);
    expect(termForDate(DEFAULT_TERMS, '2027-03-01')?.id).toBe(t2.id);
    expect(nearestTerm(DEFAULT_TERMS, '2026-08-01')?.id).toBe(t1.id);
    const grades = [grade('ma', 1, { termId: t1.id }), grade('ma', 1, { termId: t1.id }), grade('ma', 1, { termId: t1.id }), grade('ma', 3, { termId: t2.id })];
    const ma = subjects().find((s) => s.id === 'ma')!;
    expect(yearSubjectAverage(ma, grades, [t1, t2], grading({ yearMode: 'combined' }))).toBe(1.5);
    expect(yearSubjectAverage(ma, grades, [t1, t2], grading({ yearMode: 'terms' }))).toBe(2);
    expect(yearSubjectAverage(ma, grades, [t1, t2], grading({ yearMode: 'terms', yearTermWeights: [1, 2] }))).toBeCloseTo(7 / 3, 12);
    expect(yearOverallAverage(subjects(), grades, [t1, t2], grading({ yearMode: 'terms' }))).toBe(2);
  });

  it('erkennt überlappende Halbjahre', () => {
    expect(validateTerms(DEFAULT_TERMS)).toEqual([]);
    const bad = [{ ...DEFAULT_TERMS[0] }, { ...DEFAULT_TERMS[1], start: '2027-01-01' }];
    expect(validateTerms(bad).join(' ')).toMatch(/überschneiden/);
  });
});

describe('Notensimulator', () => {
  const g = grading();
  it('benötigte Note für ein Fachziel', () => {
    const ctx = sumContext([{ value: 3, weight: 1 }, { value: 2, weight: 1 }]);
    expect(contextAverage(ctx)).toBe(2.5);
    expect(requiredGradeForTarget(ctx, 2, 1)).toMatchObject({ status: 'achievable', required: 1 });
    const imp = requiredGradeForTarget(ctx, 1.5, 1);
    expect(imp.status).toBe('impossible');
    expect(imp.bestPossible).toBe(2);
    expect(requiredGradeForTarget(ctx, 3, 1)).toMatchObject({ status: 'achievable', required: 4 });
    expect(requiredGradeForTarget(ctx, 4, 1).status).toBe('always');
    expect(requiredGradeForTarget(ctx, 2, 2).required).toBe(1.5);
    expect(requiredGradeForTarget({ S: 0, W: 0 }, 2, 1).required).toBe(2);
  });

  it('schlechteste noch ausreichende Note', () => {
    expect(worstSufficientGrade(2.6, PM_OFF)?.label).toBe('2');
    expect(worstSufficientGrade(2.6, PM_ON)?.label).toBe('2-');
    expect(worstSufficientGrade(1.75, PM_ON)?.label).toBe('2+');
    expect(worstSufficientGrade(0.5, PM_ON)).toBeNull();
  });

  it('wie viele gute Noten werden benötigt?', () => {
    const ctx = sumContext([{ value: 4, weight: 1 }, { value: 4, weight: 1 }]);
    expect(countNeeded(ctx, 2.5, 1, 1)).toBe(2);
    expect(countNeeded(ctx, 2.5, 2, 1)).toBe(6);
    expect(countNeeded(ctx, 2.5, 3, 1)).toBeNull();
    expect(countNeeded(ctx, 4, 1, 1)).toBe(0);
  });

  it('benötigte Note für den Gesamtdurchschnitt', () => {
    const grades = [grade('de', 2), grade('ma', 3)];
    const stats = computeSubjectStats(subjects(), grades, g);
    const r = requiredGradeForOverall(stats, 'ma', 2.25, 1, g)!;
    expect(r.status).toBe('achievable');
    expect(r.required).toBeCloseTo(2, 12);
    const rg = requiredGradeForOverall(stats, 'ma', 2.25, 1, grading({ overallMode: 'grades' }))!;
    expect(rg.required).toBeCloseTo(1.75, 12);
    const imp = requiredGradeForOverall(stats, 'ma', 1.2, 1, g)!;
    expect(imp.status).toBe('impossible');
    expect(requiredGradeForOverall(stats, 'lat', 2, 1, g)).toBeNull();
  });

  it('Simulation verändert keine echten Daten', () => {
    const grades = [grade('ma', 3)];
    const before = JSON.stringify(grades);
    const sim = simulateStats(subjects(), grades, g, [{ subjectId: 'ma', value: 1, type: 'test' }]);
    expect(sim.find((s) => s.subject.id === 'ma')!.average).toBe(2);
    expect(JSON.stringify(grades)).toBe(before);
    expect(grades).toHaveLength(1);
  });

  it('Fächer mit wenigen Noten haben den größten Einfluss', () => {
    const grades = [grade('de', 2), grade('de', 2), grade('de', 2), grade('de', 2), grade('ma', 3)];
    const rows = subjectInfluence(subjects(), grades, g);
    expect(rows[0].subject.id).not.toBe('de');
    const ma = rows.find((r) => r.subject.id === 'ma')!;
    const de = rows.find((r) => r.subject.id === 'de')!;
    expect(ma.deltaWithOne).toBeCloseTo(-0.5, 12);
    expect(de.deltaWithOne).toBeCloseTo(-0.1, 12);
  });
});

describe('Verläufe & Serien', () => {
  it('laufender Durchschnitt', () => {
    const grades = [grade('de', 2, { date: '2026-09-01' }), grade('ma', 4, { date: '2026-09-02' })];
    const r = runningAverage(grades, subjects(), grading());
    expect(r.map((x) => x.average)).toEqual([2, 3]);
  });
  it('gute Noten in Serie', () => {
    const grades = [1, 2, 3, 2, 2, 1].map((v, i) => grade('de', v, { date: `2026-09-0${i + 1}` }));
    expect(currentGoodStreak(grades, 2.5)).toBe(3);
    expect(bestGoodStreak(grades, 2.5)).toBe(3);
    expect(currentGoodStreak([grade('de', 2.5, { date: '2026-10-01' })], 2.5)).toBe(0);
  });
});
