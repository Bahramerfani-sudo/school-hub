import { JOKER_TYPE_LABEL } from './constants';
import { isValidISODate } from './dates';
import type { Exam, ID, ISODate, JokerType, JokerUsage, Term } from './types';

export const JOKER_TYPES: JokerType[] = ['klassenarbeit', 'test'];

export function activeJokerUsages(usages: JokerUsage[]): JokerUsage[] {
  return usages.filter((u) => !u.revokedAt);
}

export interface JokerSlotState {
  type: JokerType;
  available: boolean;
  usage: JokerUsage | null;
}

/** Pro Halbjahr: je ein Joker für eine Klassenarbeit und einen Test. Neue Halbjahre erhalten automatisch neue Joker. */
export function jokerState(termId: ID | null, usages: JokerUsage[]): Record<JokerType, JokerSlotState> {
  const active = activeJokerUsages(usages);
  const result = {} as Record<JokerType, JokerSlotState>;
  for (const type of JOKER_TYPES) {
    const usage = termId ? active.find((u) => u.termId === termId && u.type === type) ?? null : null;
    result[type] = { type, available: !!termId && !usage, usage };
  }
  return result;
}

export interface JokerInput {
  id?: ID;
  type: JokerType;
  termId: ID;
  subjectId: ID;
  title: string;
  originalDate: ISODate;
  usedAt: ISODate;
  makeupDate?: ISODate | null;
  examId?: ID | null;
}

export function validateJokerUsage(input: JokerInput, usages: JokerUsage[], exams: Exam[], terms: Term[]): string[] {
  const errors: string[] = [];
  if (!JOKER_TYPES.includes(input.type)) errors.push('Unbekannter Joker-Typ.');
  if (!terms.some((t) => t.id === input.termId)) errors.push('Bitte ein gültiges Schulhalbjahr wählen.');
  if (!input.subjectId) errors.push('Bitte ein Fach wählen.');
  if (!input.title.trim()) errors.push('Bitte den Titel der Klassenarbeit bzw. des Tests angeben.');
  if (!isValidISODate(input.originalDate)) errors.push('Bitte den ursprünglichen Termin angeben.');
  if (!isValidISODate(input.usedAt)) errors.push('Bitte das Datum der Joker-Nutzung angeben.');
  if (input.makeupDate) {
    if (!isValidISODate(input.makeupDate)) errors.push('Der Nachschreibtermin ist ungültig.');
    else if (isValidISODate(input.originalDate) && input.makeupDate <= input.originalDate) {
      errors.push('Der Nachschreibtermin muss nach dem ursprünglichen Termin liegen.');
    }
  }
  const duplicate = activeJokerUsages(usages).find((u) => u.termId === input.termId && u.type === input.type && u.id !== input.id);
  if (duplicate) errors.push(`Der ${JOKER_TYPE_LABEL[input.type]} wurde in diesem Halbjahr bereits verwendet.`);
  if (input.examId) {
    const exam = exams.find((e) => e.id === input.examId);
    if (!exam) errors.push('Die verknüpfte Prüfung existiert nicht mehr.');
    else if (exam.type !== input.type) {
      errors.push(
        input.type === 'klassenarbeit'
          ? 'Ein Klassenarbeits-Joker kann nur für eine Klassenarbeit verwendet werden.'
          : 'Ein Test-Joker kann nur für einen Test verwendet werden.',
      );
    }
    const otherForExam = activeJokerUsages(usages).find((u) => u.examId === input.examId && u.id !== input.id);
    if (otherForExam) errors.push('Für diese Prüfung wurde bereits ein Joker eingesetzt.');
  }
  return errors;
}

export function jokerForExam(examId: ID, usages: JokerUsage[]): JokerUsage | null {
  return activeJokerUsages(usages).find((u) => u.examId === examId) ?? null;
}

export interface JokerStats {
  usedTotal: number;
  perTerm: { termId: ID; klassenarbeit: number; test: number }[];
  perYear: { schoolYear: string; used: number; available: number }[];
  bySubject: { subjectId: ID; count: number }[];
  upcomingMakeups: JokerUsage[];
}

export function jokerStats(usages: JokerUsage[], terms: Term[], today: ISODate): JokerStats {
  const active = activeJokerUsages(usages);
  const perTerm = terms.map((t) => ({
    termId: t.id,
    klassenarbeit: active.filter((u) => u.termId === t.id && u.type === 'klassenarbeit').length,
    test: active.filter((u) => u.termId === t.id && u.type === 'test').length,
  }));
  const years = [...new Set(terms.map((t) => t.schoolYear))].sort();
  const perYear = years.map((y) => {
    const termIds = terms.filter((t) => t.schoolYear === y).map((t) => t.id);
    const used = active.filter((u) => termIds.includes(u.termId)).length;
    return { schoolYear: y, used, available: termIds.length * 2 - used };
  });
  const subjMap = new Map<ID, number>();
  for (const u of active) subjMap.set(u.subjectId, (subjMap.get(u.subjectId) ?? 0) + 1);
  return {
    usedTotal: active.length,
    perTerm,
    perYear,
    bySubject: [...subjMap.entries()].map(([subjectId, count]) => ({ subjectId, count })).sort((a, b) => b.count - a.count),
    upcomingMakeups: active.filter((u) => u.makeupDate && u.makeupDate >= today).sort((a, b) => (a.makeupDate as string).localeCompare(b.makeupDate as string)),
  };
}
