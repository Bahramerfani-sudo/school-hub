import { MEASURES } from './constants';
import { diffDays, numberWord } from './dates';
import { formatAverage, roundHalfUp, type SubjectStat } from './grades';
import type { CardStatus, PendingHolidayDecision } from './cards';
import type { HolidayCountdown } from './calendar';
import type { JokerSlotState } from './jokers';
import { examProgress, homeworkStatus } from './planner';
import type { Exam, Homework, ID, ISODate, JokerType, MeasureRecord } from './types';

export type InsightTone = 'positive' | 'info' | 'attention';

export interface Insight {
  id: string;
  tone: InsightTone;
  icon: string;
  text: string;
  to?: string;
}

export interface InsightInput {
  today: ISODate;
  stats: SubjectStat[];
  overall: number | null;
  overallTarget: number | null;
  homework: Homework[];
  weekHomework: Homework[];
  cards: CardStatus;
  daysSinceLastCard: { days: number; hasCards: boolean };
  pendingHolidays: PendingHolidayDecision[];
  pendingMeasures: MeasureRecord[];
  openMeasures: MeasureRecord[];
  jokers: Record<JokerType, JokerSlotState> | null;
  nextKA: { exam: Exam; date: ISODate } | null;
  nextTest: { exam: Exam; date: ISODate } | null;
  holiday: HolidayCountdown | null;
  subjectName: (id: ID) => string;
}

function inDays(date: ISODate, today: ISODate): string {
  const d = diffDays(date, today);
  if (d === 0) return 'heute';
  if (d === 1) return 'morgen';
  if (d === 2) return 'übermorgen';
  return d > 0 ? `in ${numberWord(d)} Tagen` : `vor ${numberWord(-d)} Tagen`;
}

/** Regelbasierte Hinweise aus den tatsächlich gespeicherten Daten (keine KI, keine externen Dienste). */
export function generateInsights(i: InsightInput): Insight[] {
  const out: Insight[] = [];

  // Ferien-Entscheidung & Maßnahmen zuerst (Handlungsbedarf)
  for (const p of i.pendingHolidays.slice(0, 1)) {
    out.push({
      id: `holiday-${p.holiday.id}`,
      tone: 'attention',
      icon: 'calendar-check',
      text: `Die ${p.holiday.name} sind vorbei. Wurden gelbe Karten entfernt? Trage es ein, damit dein Kartenstand stimmt.`,
      to: '/karten',
    });
  }
  if (i.pendingMeasures.length) {
    const m = i.pendingMeasures[0];
    out.push({
      id: `measure-pending-${m.id}`,
      tone: 'attention',
      icon: 'help',
      text: `Stufe ${m.level} („${MEASURES[m.level].title}“) wurde nach einem Kartenabbau erneut erreicht. Bitte bestätige, ob die Maßnahme erneut gilt.`,
      to: '/karten',
    });
  }

  // Fachentwicklung durch die letzte Note (nur wenn sich die angezeigten Werte unterscheiden)
  const changed = i.stats
    .filter((s) => s.counted && s.lastChange != null && s.average != null && s.grades.length >= 2)
    .map((s) => {
      const after = s.average as number;
      const before = after - (s.lastChange as number);
      return { s, before, after, last: s.grades[s.grades.length - 1] };
    })
    .filter((x) => roundHalfUp(x.before, 2) !== roundHalfUp(x.after, 2) && diffDays(i.today, x.last.date) <= 21)
    .sort((a, b) => b.last.date.localeCompare(a.last.date))
    .slice(0, 2);
  for (const c of changed) {
    const better = c.after < c.before;
    out.push({
      id: `trend-${c.s.subject.id}`,
      tone: better ? 'positive' : 'info',
      icon: better ? 'trending-up' : 'trending-down',
      text: better
        ? `Dein Durchschnitt in ${c.s.subject.name} hat sich durch die letzte Note von ${formatAverage(c.before)} auf ${formatAverage(c.after)} verbessert.`
        : `Dein Durchschnitt in ${c.s.subject.name} hat sich durch die letzte Note von ${formatAverage(c.before)} auf ${formatAverage(c.after)} verschlechtert.`,
      to: `/noten/fach/${c.s.subject.id}`,
    });
  }

  // Zielwert
  if (i.overall != null && i.overallTarget != null) {
    if (i.overall <= i.overallTarget + 1e-9) {
      out.push({
        id: 'target-met',
        tone: 'positive',
        icon: 'target',
        text:
          roundHalfUp(i.overall, 2) < roundHalfUp(i.overallTarget, 2)
            ? `Dein Notendurchschnitt von ${formatAverage(i.overall)} ist besser als dein Zielwert ${formatAverage(i.overallTarget)}.`
            : `Dein Notendurchschnitt erreicht genau deinen Zielwert von ${formatAverage(i.overallTarget)}.`,
        to: '/ziele',
      });
    } else {
      out.push({
        id: 'target-gap',
        tone: 'info',
        icon: 'target',
        text: `Bis zu deinem Zielwert ${formatAverage(i.overallTarget)} fehlen noch ${formatAverage(i.overall - i.overallTarget)}. Der Notensimulator zeigt dir, was du dafür brauchst.`,
        to: '/noten/simulator',
      });
    }
  }

  // Hausaufgaben
  const week = i.weekHomework;
  const overdue = i.homework.filter((h) => homeworkStatus(h, i.today) === 'ueberfaellig');
  if (overdue.length) {
    out.push({
      id: 'hw-overdue',
      tone: 'attention',
      icon: 'alarm',
      text: overdue.length === 1 ? 'Eine Hausaufgabe ist überfällig.' : `${overdue.length} Hausaufgaben sind überfällig.`,
      to: '/hausaufgaben',
    });
  }
  if (week.length && week.every((h) => h.status === 'erledigt')) {
    out.push({ id: 'hw-week-done', tone: 'positive', icon: 'check', text: 'Du hast diese Woche alle Hausaufgaben erledigt.', to: '/hausaufgaben' });
  } else {
    const tomorrow = i.homework.filter((h) => h.status !== 'erledigt' && diffDays(h.dueDate, i.today) === 1);
    if (tomorrow.length) {
      out.push({
        id: 'hw-tomorrow',
        tone: 'info',
        icon: 'notebook',
        text: tomorrow.length === 1 ? `Morgen fällig: ${tomorrow[0].title} (${i.subjectName(tomorrow[0].subjectId)}).` : `Morgen sind ${tomorrow.length} Hausaufgaben fällig.`,
        to: '/hausaufgaben',
      });
    }
  }

  // Gelbe Karten
  if (i.cards.active > 0 && i.cards.toNext != null) {
    const n = i.cards.toNext;
    out.push({
      id: 'cards-next',
      tone: n === 1 ? 'attention' : 'info',
      icon: 'shield',
      text:
        n === 1
          ? `Bis zur nächsten Maßnahmenstufe (${i.cards.nextLevel} Karten) fehlt noch eine gelbe Karte.`
          : `Bis zur nächsten Maßnahmenstufe fehlen noch ${numberWord(n)} gelbe Karten.`,
      to: '/karten',
    });
  } else if (i.cards.active === 0 && i.daysSinceLastCard.hasCards && i.daysSinceLastCard.days >= 7) {
    out.push({
      id: 'cards-free',
      tone: 'positive',
      icon: 'shield-check',
      text: `Seit ${i.daysSinceLastCard.days} Tagen keine gelbe Karte und aktuell keine aktive Karte.`,
      to: '/karten',
    });
  }
  if (i.openMeasures.length) {
    const m = i.openMeasures[0];
    out.push({ id: `measure-open-${m.id}`, tone: 'info', icon: 'clipboard', text: `Offene Maßnahme: ${MEASURES[m.level].title}. Markiere sie als begonnen oder abgeschlossen, sobald es so weit ist.`, to: '/karten' });
  }

  // Joker
  if (i.jokers) {
    const ka = i.jokers.klassenarbeit.available;
    const t = i.jokers.test.available;
    if (ka && t) out.push({ id: 'joker-both', tone: 'info', icon: 'ticket', text: 'Dein Klassenarbeits- und dein Testjoker sind in diesem Halbjahr noch verfügbar.', to: '/joker' });
    else if (t) out.push({ id: 'joker-test', tone: 'info', icon: 'ticket', text: 'Dein Testjoker ist noch verfügbar.', to: '/joker' });
    else if (ka) out.push({ id: 'joker-ka', tone: 'info', icon: 'ticket', text: 'Dein Klassenarbeitsjoker ist noch verfügbar.', to: '/joker' });
  }

  // Prüfungen
  for (const next of [i.nextKA, i.nextTest]) {
    if (!next) continue;
    const d = diffDays(next.date, i.today);
    if (d > 14) continue;
    const kind = next.exam.type === 'klassenarbeit' ? 'Klassenarbeit' : 'Test';
    const article = next.exam.type === 'klassenarbeit' ? 'Deine nächste' : 'Dein nächster';
    const verb = d === 0 ? 'ist' : 'findet';
    const when = inDays(next.date, i.today);
    const progress = Math.round(examProgress(next.exam) * 100);
    const prep = next.exam.checklist.length || next.exam.manualProgress ? ` Vorbereitung: ${progress} %.` : '';
    out.push({
      id: `exam-${next.exam.id}`,
      tone: d <= 2 && progress < 100 ? 'attention' : 'info',
      icon: 'clipboard',
      text: `${article} ${kind} (${i.subjectName(next.exam.subjectId)}) ${verb} ${when}${d === 0 ? '' : ' statt'}.${prep}`,
      to: '/pruefungen',
    });
  }

  // Ferien-Countdown
  if (i.holiday && i.holiday.daysUntil <= 30) {
    const n = i.holiday.schoolDays;
    out.push({
      id: 'holiday-countdown',
      tone: 'positive',
      icon: 'palm',
      text:
        n === 0
          ? `Die ${i.holiday.holiday.name} beginnen ${inDays(i.holiday.holiday.start, i.today)}.`
          : `Noch ${n} ${n === 1 ? 'Schultag' : 'Schultage'} bis zu den ${i.holiday.holiday.name}.`,
      to: '/kalender',
    });
  }

  return out;
}
