import { addDays, endOfWeek, isValidISODate, startOfWeek } from './dates';
import type { EffectiveHomeworkStatus, Exam, ExamType, Grade, Homework, ID, ISODate, JokerUsage, Priority } from './types';
import { jokerForExam } from './jokers';

// ---------------------------------------------------------------------------
// Hausaufgaben
// ---------------------------------------------------------------------------

/** „Überfällig“ wird automatisch bestimmt: nicht erledigt und Abgabedatum vor heute. */
export function homeworkStatus(hw: Homework, today: ISODate): EffectiveHomeworkStatus {
  if (hw.status === 'erledigt') return 'erledigt';
  if (hw.dueDate < today) return 'ueberfaellig';
  return hw.status;
}

const PRIORITY_RANK: Record<Priority, number> = { hoch: 0, mittel: 1, niedrig: 2 };

export function compareHomework(a: Homework, b: Homework, today: ISODate): number {
  const sa = homeworkStatus(a, today) === 'erledigt' ? 1 : 0;
  const sb = homeworkStatus(b, today) === 'erledigt' ? 1 : 0;
  if (sa !== sb) return sa - sb;
  if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
  return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
}

export interface HomeworkStats {
  total: number;
  done: number;
  open: number;
  inProgress: number;
  overdue: number;
  /** erledigt / alle (0–1), null ohne Aufgaben */
  completionRate: number | null;
  /** rechtzeitig erledigt / erledigt */
  onTimeRate: number | null;
  estimatedOpenMinutes: number;
}

export function homeworkStats(list: Homework[], today: ISODate): HomeworkStats {
  let done = 0;
  let open = 0;
  let inProgress = 0;
  let overdue = 0;
  let onTime = 0;
  let minutes = 0;
  for (const hw of list) {
    const s = homeworkStatus(hw, today);
    if (s === 'erledigt') {
      done++;
      const completedDay = hw.completedAt ? hw.completedAt.slice(0, 10) : null;
      if (!completedDay || completedDay <= hw.dueDate) onTime++;
    } else {
      if (s === 'ueberfaellig') overdue++;
      else if (s === 'in_bearbeitung') inProgress++;
      else open++;
      minutes += hw.estimatedMinutes ?? 0;
    }
  }
  return {
    total: list.length,
    done,
    open,
    inProgress,
    overdue,
    completionRate: list.length ? done / list.length : null,
    onTimeRate: done ? onTime / done : null,
    estimatedOpenMinutes: minutes,
  };
}

export function homeworkThisWeek(list: Homework[], today: ISODate): Homework[] {
  const from = startOfWeek(today);
  const to = endOfWeek(today);
  return list.filter((h) => h.dueDate >= from && h.dueDate <= to);
}

export function validateHomework(input: Partial<Homework>): string[] {
  const errors: string[] = [];
  if (!input.subjectId) errors.push('Bitte ein Fach wählen.');
  if (!input.title?.trim()) errors.push('Bitte einen Titel angeben.');
  if (!isValidISODate(input.dueDate)) errors.push('Bitte ein gültiges Abgabedatum angeben.');
  if (input.estimatedMinutes != null && (input.estimatedMinutes < 0 || input.estimatedMinutes > 1440)) {
    errors.push('Der Zeitaufwand muss zwischen 0 und 1440 Minuten liegen.');
  }
  return errors;
}

// ---------------------------------------------------------------------------
// Klassenarbeiten & Tests
// ---------------------------------------------------------------------------

export function examProgress(exam: Exam): number {
  if (exam.checklist.length) return exam.checklist.filter((c) => c.done).length / exam.checklist.length;
  return Math.min(1, Math.max(0, (exam.manualProgress ?? 0) / 100));
}

export function gradeForExam(examId: ID, grades: Grade[]): Grade | null {
  return grades.find((g) => g.examId === examId) ?? null;
}

export type ExamPhase = 'geplant' | 'heute' | 'nachschreiben' | 'vorbei' | 'benotet';

export function examPhase(exam: Exam, today: ISODate, grades: Grade[], usages: JokerUsage[]): ExamPhase {
  if (gradeForExam(exam.id, grades)) return 'benotet';
  const joker = jokerForExam(exam.id, usages);
  const makeup = exam.makeupDate ?? joker?.makeupDate ?? null;
  if (joker || (makeup && exam.date < today)) {
    if (!makeup || makeup >= today) return 'nachschreiben';
    return 'vorbei';
  }
  if (exam.date === today) return 'heute';
  if (exam.date > today) return 'geplant';
  return 'vorbei';
}

/** Maßgeblicher Termin: bei eingesetztem Joker der Nachschreibtermin. */
export function examEffectiveDate(exam: Exam, usages: JokerUsage[]): ISODate | null {
  const joker = jokerForExam(exam.id, usages);
  if (joker) return exam.makeupDate ?? joker.makeupDate ?? null;
  return exam.date;
}

export function upcomingExams(exams: Exam[], today: ISODate, usages: JokerUsage[], grades: Grade[], type?: ExamType): { exam: Exam; date: ISODate }[] {
  return exams
    .filter((e) => (!type || e.type === type) && !gradeForExam(e.id, grades))
    .map((exam) => ({ exam, date: examEffectiveDate(exam, usages) }))
    .filter((x): x is { exam: Exam; date: ISODate } => !!x.date && x.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.exam.time ?? '').localeCompare(b.exam.time ?? ''));
}

export function validateExam(input: Partial<Exam>): string[] {
  const errors: string[] = [];
  if (!input.subjectId) errors.push('Bitte ein Fach wählen.');
  if (input.type !== 'klassenarbeit' && input.type !== 'test') errors.push('Bitte die Prüfungsart wählen.');
  if (!isValidISODate(input.date)) errors.push('Bitte ein gültiges Datum angeben.');
  if (!input.title?.trim()) errors.push('Bitte einen Titel angeben.');
  if (input.makeupDate && isValidISODate(input.date) && input.makeupDate <= (input.date as string)) {
    errors.push('Der Nachschreibtermin muss nach dem ursprünglichen Termin liegen.');
  }
  if (input.targetGrade != null && (input.targetGrade < 1 || input.targetGrade > 6)) errors.push('Die angestrebte Note muss zwischen 1 und 6 liegen.');
  return errors;
}

/** Tage in der Woche ab Montag (für Wochenübersichten). */
export function weekDays(today: ISODate): ISODate[] {
  const start = startOfWeek(today);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}
