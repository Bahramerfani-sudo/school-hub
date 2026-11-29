import { activeRemovals, cardStatus, computeCardTimeline, daysSinceLastCard, measureApplies, pendingHolidayDecisions, type CardStatus, type CardTimeline, type PendingHolidayDecision } from '../domain/cards';
import { firstSchoolDayAfter, holidayCountdown, type HolidayCountdown } from '../domain/calendar';
import {
  bestGoodStreak,
  computeSubjectStats,
  currentGoodStreak,
  isCountedSubject,
  nearestTerm,
  overallAverage,
  termsOfYear,
  yearOverallAverage,
  yearSubjectAverage,
  type SubjectStat,
} from '../domain/grades';
import { earnedAchievements, goalCurrentAverage, goalProgress, type GoalContext, type AchievementInputs } from '../domain/goals';
import { jokerState, type JokerSlotState } from '../domain/jokers';
import { examProgress, gradeForExam, homeworkStatus, homeworkThisWeek, upcomingExams } from '../domain/planner';
import type { AppData, Exam, Grade, ID, ISODate, JokerType, MeasureRecord, Subject, Term } from '../domain/types';
import type { TimetableContext } from '../domain/timetable';

/** Merkt sich das letzte Ergebnis, solange alle Argumente identisch (===) sind. */
export function memo<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  let lastArgs: A | null = null;
  let last: R;
  return (...args: A) => {
    if (lastArgs && lastArgs.length === args.length && args.every((a, i) => a === (lastArgs as A)[i])) return last;
    lastArgs = args;
    last = fn(...args);
    return last;
  };
}

export const selectTimeline = memo((cards: AppData['cards'], removals: AppData['cardRemovals']) => computeCardTimeline(cards, removals));

export function currentTermOf(settings: AppData['settings'], today: ISODate): Term | null {
  if (settings.termOverride) {
    const t = settings.terms.find((x) => x.id === settings.termOverride);
    if (t) return t;
  }
  return nearestTerm(settings.terms, today);
}

const selectStats = memo((subjects: Subject[], grades: Grade[], grading: AppData['settings']['grading']) => computeSubjectStats(subjects, grades, grading));
const selectTermGrades = memo((grades: Grade[], termId: string | null) => (termId ? grades.filter((g) => g.termId === termId) : grades));
const selectTermStats = memo((subjects: Subject[], grades: Grade[], grading: AppData['settings']['grading']) => computeSubjectStats(subjects, grades, grading));
const selectYearGrades = memo((grades: Grade[], termIds: string) => {
  const set = new Set(termIds.split('|'));
  return grades.filter((g) => set.has(g.termId));
});
const selectYearStats = memo((subjects: Subject[], grades: Grade[], grading: AppData['settings']['grading']) => computeSubjectStats(subjects, grades, grading));

export interface Derived {
  today: ISODate;
  currentTerm: Term | null;
  yearTerms: Term[];
  subjectMap: Map<ID, Subject>;
  subjectName: (id: ID | null | undefined) => string;
  termGrades: Grade[];
  termStats: SubjectStat[];
  termAverage: number | null;
  yearStats: SubjectStat[];
  yearAverage: number | null;
  allStats: SubjectStat[];
  allAverage: number | null;
  timeline: CardTimeline;
  cardStatus: CardStatus;
  daysSinceLastCard: { days: number; hasCards: boolean };
  pendingHolidays: PendingHolidayDecision[];
  measuresPending: MeasureRecord[];
  measuresOpen: MeasureRecord[];
  jokers: Record<JokerType, JokerSlotState>;
  nextKA: { exam: Exam; date: ISODate } | null;
  nextTest: { exam: Exam; date: ISODate } | null;
  upcoming: { exam: Exam; date: ISODate }[];
  holiday: HolidayCountdown | null;
  goalContext: GoalContext;
  timetable: TimetableContext;
}

const subjectMapOf = memo((subjects: Subject[]) => new Map(subjects.map((s) => [s.id, s])));

export function computeDerived(data: AppData, today: ISODate): Derived {
  const { settings } = data;
  const currentTerm = currentTermOf(settings, today);
  const yearTerms = currentTerm ? termsOfYear(settings.terms, currentTerm.schoolYear) : [];
  const subjectMap = subjectMapOf(data.subjects);
  const subjectName = (id: ID | null | undefined) => (id ? subjectMap.get(id)?.name ?? 'Unbekanntes Fach' : '');

  const termGrades = selectTermGrades(data.grades, currentTerm?.id ?? null);
  const termStats = selectTermStats(data.subjects, termGrades, settings.grading);
  const termAverage = overallAverage(termStats, settings.grading);
  const yearGrades = selectYearGrades(data.grades, yearTerms.map((t) => t.id).join('|'));
  const yearStats = selectYearStats(data.subjects, yearGrades, settings.grading);
  const yearAverage = yearTerms.length ? yearOverallAverage(data.subjects, data.grades, yearTerms, settings.grading) : null;
  const allStats = selectStats(data.subjects, data.grades, settings.grading);
  const allAverage = overallAverage(allStats, settings.grading);

  const timeline = selectTimeline(data.cards, data.cardRemovals);
  const status = cardStatus(timeline.active);
  const since = daysSinceLastCard(data.cards, today, settings.trackingStart);
  const pendingHolidays = pendingHolidayDecisions(data.holidays, data.cardRemovals, data.cards, today, (h) => firstSchoolDayAfter(h.end, data.holidays, data.events));
  const live = data.measures.filter((m) => !m.stale);
  const measuresPending = live.filter((m) => m.decision === 'pending');
  const measuresOpen = live.filter((m) => measureApplies(m) && m.status !== 'abgeschlossen');

  const upcoming = upcomingExams(data.exams, today, data.jokers, data.grades);
  const nextKA = upcoming.find((u) => u.exam.type === 'klassenarbeit') ?? null;
  const nextTest = upcoming.find((u) => u.exam.type === 'test') ?? null;

  const week = homeworkThisWeek(data.homework, today);
  const countedGradesAll = data.grades.filter((g) => {
    const s = subjectMap.get(g.subjectId);
    return s ? isCountedSubject(s) : false;
  });

  const goalContext: GoalContext = {
    overall: { term: termAverage, year: yearAverage, all: allAverage },
    subjectAverage: (id, scope) => {
      const s = subjectMap.get(id);
      if (!s) return null;
      if (scope === 'term') return termStats.find((x) => x.subject.id === id)?.average ?? null;
      if (scope === 'year') return yearTerms.length ? yearSubjectAverage(s, data.grades, yearTerms, settings.grading) : null;
      return allStats.find((x) => x.subject.id === id)?.average ?? null;
    },
    subjectName: (id) => subjectName(id),
    daysWithoutCard: since.days,
    homeworkWeek: { total: week.length, done: week.filter((h) => h.status === 'erledigt').length },
    exams: data.exams,
    nextExam: nextKA?.exam ?? null,
    goodStreak: currentGoodStreak(countedGradesAll, settings.grading.goodThreshold),
    goodThreshold: settings.grading.goodThreshold,
  };

  return {
    today,
    currentTerm,
    yearTerms,
    subjectMap,
    subjectName,
    termGrades,
    termStats,
    termAverage,
    yearStats,
    yearAverage,
    allStats,
    allAverage,
    timeline,
    cardStatus: status,
    daysSinceLastCard: since,
    pendingHolidays,
    measuresPending,
    measuresOpen,
    jokers: jokerState(currentTerm?.id ?? null, data.jokers),
    nextKA,
    nextTest,
    upcoming,
    holiday: holidayCountdown(today, data.holidays, data.events),
    goalContext,
    timetable: {
      periods: data.periods,
      lessons: data.lessons,
      changes: data.lessonChanges,
      groups: settings.groups,
      showAll: settings.showAllGroups,
      holidays: data.holidays,
      events: data.events,
    },
  };
}

export const getDerived = memo(computeDerived);

export function achievementInputs(data: AppData, d: Derived): AchievementInputs {
  const counted = data.grades.filter((g) => {
    const s = d.subjectMap.get(g.subjectId);
    return s ? isCountedSubject(s) : false;
  });
  const pending = data.homework.filter((h) => homeworkStatus(h, d.today) !== 'erledigt').length;
  const gradeGoalReached =
    data.goals.some((g) => (g.kind === 'overall_average' || g.kind === 'subject_average') && (g.achievedAt || goalProgress(g, d.goalContext).achieved)) ||
    (data.settings.grading.overallTarget != null && d.termAverage != null && d.termAverage <= data.settings.grading.overallTarget);
  const preparedBeforeExam = data.exams.some((e) => e.checklist.length >= 2 && examProgress(e) >= 1 && e.date >= d.today && !gradeForExam(e.id, data.grades));
  return {
    gradeCount: data.grades.length,
    daysWithoutCard: d.daysSinceLastCard.days,
    bestGoodStreak: bestGoodStreak(counted, data.settings.grading.goodThreshold),
    homework: { total: data.homework.length, done: data.homework.filter((h) => h.status === 'erledigt').length, pending },
    gradeGoalReached,
    preparedBeforeExam,
  };
}

export { earnedAchievements, goalCurrentAverage, activeRemovals };
