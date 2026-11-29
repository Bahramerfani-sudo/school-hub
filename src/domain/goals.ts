import { formatAverage } from './grades';
import type { Exam, Goal, GoalKind, ID } from './types';
import { examProgress } from './planner';

export type Scope = 'term' | 'year' | 'all';

export interface GoalContext {
  overall: Record<Scope, number | null>;
  subjectAverage: (subjectId: ID, scope: Scope) => number | null;
  subjectName: (subjectId: ID) => string;
  daysWithoutCard: number;
  homeworkWeek: { total: number; done: number };
  exams: Exam[];
  nextExam: Exam | null;
  goodStreak: number;
  goodThreshold: number;
}

export interface GoalProgress {
  ratio: number;
  achieved: boolean;
  current: string;
  target: string;
  hint: string;
  /** Ziel wird live bewertet (z. B. wöchentlich) und nicht dauerhaft als erreicht gespeichert */
  live: boolean;
}

export const GOAL_KINDS: { id: GoalKind; label: string; description: string }[] = [
  { id: 'overall_average', label: 'Gesamtdurchschnitt', description: 'Einen bestimmten Gesamtdurchschnitt erreichen' },
  { id: 'subject_average', label: 'Fachdurchschnitt', description: 'Ein Fach auf einen Zielwert verbessern' },
  { id: 'no_cards', label: 'Ohne gelbe Karte', description: 'Eine Anzahl Tage ohne gelbe Karte' },
  { id: 'homework_week', label: 'Hausaufgaben der Woche', description: 'Alle Hausaufgaben dieser Woche erledigen' },
  { id: 'exam_prepared', label: 'Prüfungsvorbereitung', description: 'Für eine Klassenarbeit vollständig vorbereitet sein' },
  { id: 'good_streak', label: 'Gute Noten in Serie', description: 'Mehrere gute Noten hintereinander' },
  { id: 'custom', label: 'Eigenes Ziel', description: 'Fortschritt selbst festhalten' },
];

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function averageProgress(current: number | null, target: number, baseline: number | null | undefined): number {
  if (current == null) return 0;
  if (current <= target) return 1;
  if (baseline != null && baseline > target) return clamp01((baseline - current) / (baseline - target));
  return 0;
}

export function goalCurrentAverage(goal: Goal, ctx: GoalContext): number | null {
  const scope = goal.scope ?? 'term';
  if (goal.kind === 'overall_average') return ctx.overall[scope];
  if (goal.kind === 'subject_average' && goal.subjectId) return ctx.subjectAverage(goal.subjectId, scope);
  return null;
}

export function goalProgress(goal: Goal, ctx: GoalContext): GoalProgress {
  const target = goal.target ?? 0;
  switch (goal.kind) {
    case 'overall_average':
    case 'subject_average': {
      const current = goalCurrentAverage(goal, ctx);
      const achieved = current != null && current <= target + 1e-9;
      const gap = current != null ? current - target : null;
      return {
        ratio: averageProgress(current, target, goal.baseline),
        achieved,
        current: formatAverage(current),
        target: formatAverage(target),
        hint:
          current == null
            ? 'Noch keine Noten im gewählten Zeitraum.'
            : achieved
              ? 'Ziel erreicht – stark!'
              : `Noch ${formatAverage(gap)} bis zum Ziel.`,
        live: false,
      };
    }
    case 'no_cards': {
      const days = ctx.daysWithoutCard;
      return {
        ratio: target > 0 ? clamp01(days / target) : 1,
        achieved: days >= target,
        current: `${days} ${days === 1 ? 'Tag' : 'Tage'}`,
        target: `${target} Tage`,
        hint: days >= target ? 'Ziel erreicht!' : `Noch ${target - days} ${target - days === 1 ? 'Tag' : 'Tage'}.`,
        live: false,
      };
    }
    case 'homework_week': {
      const { total, done } = ctx.homeworkWeek;
      return {
        ratio: total ? done / total : 0,
        achieved: total > 0 && done === total,
        current: `${done}/${total}`,
        target: 'alle',
        hint: total === 0 ? 'Diese Woche sind keine Hausaufgaben eingetragen.' : done === total ? 'Alles erledigt für diese Woche.' : `${total - done} offen.`,
        live: true,
      };
    }
    case 'exam_prepared': {
      const exam = goal.examId ? ctx.exams.find((e) => e.id === goal.examId) ?? null : ctx.nextExam;
      if (!exam) return { ratio: 0, achieved: false, current: '–', target: '100 %', hint: 'Keine passende Klassenarbeit gefunden.', live: !goal.examId };
      const p = examProgress(exam);
      return {
        ratio: p,
        achieved: p >= 1,
        current: `${Math.round(p * 100)} %`,
        target: '100 %',
        hint: `${exam.title} · ${ctx.subjectName(exam.subjectId)}`,
        live: !goal.examId,
      };
    }
    case 'good_streak': {
      const n = ctx.goodStreak;
      return {
        ratio: target > 0 ? clamp01(n / target) : 1,
        achieved: n >= target,
        current: String(n),
        target: String(target),
        hint: `Als gut zählt eine Note besser als ${formatAverage(ctx.goodThreshold, 1)}.`,
        live: false,
      };
    }
    case 'custom': {
      const ratio = goal.customDone ? 1 : clamp01((goal.customProgress ?? 0) / 100);
      return { ratio, achieved: ratio >= 1, current: `${Math.round(ratio * 100)} %`, target: '100 %', hint: 'Fortschritt manuell festgehalten.', live: false };
    }
  }
}

// ---------------------------------------------------------------------------
// Auszeichnungen
// ---------------------------------------------------------------------------

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  icon: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-grade', title: 'Der Anfang ist gemacht', description: 'Die erste Note eingetragen.', icon: 'sparkles' },
  { id: 'no-cards-30', title: '30 Tage ohne gelbe Karte', description: 'Einen Monat lang keine gelbe Karte.', icon: 'shield' },
  { id: 'good-streak-5', title: 'Fünf gute Noten hintereinander', description: 'Fünf gute Noten in Folge.', icon: 'flame' },
  { id: 'homework-all-done', title: 'Alle Hausaufgaben erledigt', description: 'Keine offene oder überfällige Hausaufgabe.', icon: 'check' },
  { id: 'grade-goal', title: 'Persönliches Notenziel erreicht', description: 'Ein Durchschnittsziel erreicht.', icon: 'target' },
  { id: 'well-prepared', title: 'Bestens vorbereitet', description: 'Lern-Checkliste vor der Prüfung komplett abgehakt.', icon: 'medal' },
];

export interface AchievementInputs {
  gradeCount: number;
  daysWithoutCard: number;
  bestGoodStreak: number;
  homework: { total: number; done: number; pending: number };
  gradeGoalReached: boolean;
  preparedBeforeExam: boolean;
}

export function earnedAchievements(i: AchievementInputs): string[] {
  const out: string[] = [];
  if (i.gradeCount >= 1) out.push('first-grade');
  if (i.daysWithoutCard >= 30) out.push('no-cards-30');
  if (i.bestGoodStreak >= 5) out.push('good-streak-5');
  if (i.homework.done >= 1 && i.homework.pending === 0) out.push('homework-all-done');
  if (i.gradeGoalReached) out.push('grade-goal');
  if (i.preparedBeforeExam) out.push('well-prepared');
  return out;
}
