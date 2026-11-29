import { describe, expect, it } from 'vitest';
import { computeCardTimeline, syncMeasures } from '../src/domain/cards';
import { computeSubjectStats, overallAverage, runningAverage } from '../src/domain/grades';
import { buildExport, validateImport } from '../src/domain/importExport';
import { createInitialData } from '../src/domain/seed';
import { buildDataIndex, searchItems } from '../src/domain/search';
import { addDays } from '../src/domain/dates';
import type { Grade, YellowCard } from '../src/domain/types';

describe('Sehr große Datenbestände', () => {
  const data = createInitialData('2026-11-29', '2026-11-29T10:00:00.000Z');
  const graded = data.subjects.filter((s) => s.graded && s.enrolled);
  const grades: Grade[] = Array.from({ length: 10_000 }, (_, i) => ({
    id: `g${i}`,
    subjectId: graded[i % graded.length].id,
    value: 1 + (i % 6),
    raw: String(1 + (i % 6)),
    date: addDays('2020-01-01', i % 2500),
    title: `Note ${i}`,
    type: i % 3 ? 'test' : 'klassenarbeit',
    weight: null,
    termId: '2026-27-1',
    createdAt: `2026-01-01T00:00:00.${String(i % 1000).padStart(3, '0')}Z`,
    updatedAt: '',
  }));
  const cards: YellowCard[] = Array.from({ length: 2_000 }, (_, i) => ({
    id: `c${i}`,
    date: addDays('2020-01-01', i),
    reason: 'x',
    category: 'stoerung',
    termId: '2026-27-1',
    createdAt: `x${i}`,
    updatedAt: '',
  }));

  it('Berechnungen bleiben schnell (10 000 Noten, 2 000 Karten)', () => {
    let t = performance.now();
    const stats = computeSubjectStats(data.subjects, grades, data.settings.grading);
    const avg = overallAverage(stats, data.settings.grading);
    expect(avg).toBeCloseTo(3.5, 1);
    expect(performance.now() - t).toBeLessThan(500);

    t = performance.now();
    expect(runningAverage(grades, data.subjects, data.settings.grading)).toHaveLength(10_000);
    expect(performance.now() - t).toBeLessThan(1500);

    t = performance.now();
    const tl = computeCardTimeline(cards, []);
    expect(tl.active).toBe(2_000);
    expect(syncMeasures(tl.crossings, [], 'now', () => 'id').creates).toHaveLength(4);
    expect(performance.now() - t).toBeLessThan(500);
  });

  it('Import/Export und Suche mit großem Datenbestand', () => {
    const big = { ...data, grades, cards };
    const text = JSON.stringify(buildExport(big, 'real', 'now'));
    const t = performance.now();
    const res = validateImport(text, '2026-11-29');
    expect(res.ok).toBe(true);
    expect(res.data?.grades).toHaveLength(10_000);
    expect(performance.now() - t).toBeLessThan(3000);
    const idx = buildDataIndex(big);
    const t2 = performance.now();
    expect(searchItems('Note 9999', idx).length).toBeGreaterThan(0);
    expect(performance.now() - t2).toBeLessThan(500);
  });
});
