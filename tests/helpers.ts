import { DEFAULT_TYPE_WEIGHTS } from '../src/domain/constants';
import { seedSubjects } from '../src/domain/seed';
import type { AssessmentType, Grade, GradingSettings, Subject, YellowCard } from '../src/domain/types';

export const grading = (over: Partial<GradingSettings> = {}): GradingSettings => ({
  typeWeights: { ...DEFAULT_TYPE_WEIGHTS },
  overallMode: 'subjects',
  yearMode: 'combined',
  yearTermWeights: [1, 1],
  plusMinus: { enabled: false, plus: 0.25, minus: 0.25 },
  allowDecimals: true,
  goodThreshold: 2.5,
  overallTarget: null,
  ...over,
});

let n = 0;
export function grade(subjectId: string, value: number, over: Partial<Grade> = {}): Grade {
  n++;
  return {
    id: `g${n}`,
    subjectId,
    value,
    raw: String(value),
    date: over.date ?? `2026-09-${String((n % 27) + 1).padStart(2, '0')}`,
    title: 'Test',
    type: (over.type as AssessmentType) ?? 'test',
    weight: null,
    termId: '2026-27-1',
    createdAt: `2026-01-01T00:00:${String(n % 60).padStart(2, '0')}.${String(n).padStart(3, '0')}Z`,
    updatedAt: '',
    ...over,
  };
}

export function subjects(): Subject[] {
  return seedSubjects().map((s) => (s.kind === 'language' ? { ...s, enrolled: s.id === 'spa' } : s));
}

let c = 0;
export function card(date: string, over: Partial<YellowCard> = {}): YellowCard {
  c++;
  return {
    id: `c${c}`,
    date,
    reason: 'Grund',
    category: 'stoerung',
    termId: '2026-27-1',
    createdAt: `2026-01-01T00:00:00.${String(c).padStart(3, '0')}Z`,
    updatedAt: '',
    ...over,
  };
}
