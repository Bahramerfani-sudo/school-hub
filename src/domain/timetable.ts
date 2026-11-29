import { addDays, berlinToEpoch, minutesOf, weekdayOf, zonedParts } from './dates';
import { dayInfo, type DayInfo } from './calendar';
import type { CalendarEvent, GroupCategory, Holiday, HHMM, ID, ISODate, Lesson, LessonChange, Period, Settings } from './types';

export interface TimetableContext {
  periods: Period[];
  lessons: Lesson[];
  changes: LessonChange[];
  groups: Settings['groups'];
  showAll: boolean;
  holidays: Holiday[];
  events: CalendarEvent[];
}

export type Membership = 'mine' | 'other' | 'unknown';

/** Gehört die Stunde zu meinem persönlichen Plan? */
export function membership(lesson: Pick<Lesson, 'group'>, groups: Settings['groups']): Membership {
  if (!lesson.group) return 'mine';
  const { category, option } = lesson.group;
  if (category === 'language') return groups.language == null ? 'unknown' : groups.language === option ? 'mine' : 'other';
  if (category === 'elective') return groups.elective == null ? 'unknown' : groups.elective === option ? 'mine' : 'other';
  if (groups.support == null) return 'unknown';
  return groups.support.includes(option) ? 'mine' : 'other';
}

export interface SlotEntry {
  key: string;
  lesson: Lesson | null;
  change: LessonChange | null;
  subjectId: ID | null;
  title: string;
  teacher: string;
  room: string;
  membership: Membership;
  groupCategory: GroupCategory | null;
  cancelled: boolean;
  substitution: boolean;
  roomChanged: boolean;
  extra: boolean;
  originalTeacher?: string;
  originalRoom?: string;
}

export interface Slot {
  period: Period;
  /** sichtbare Einträge (je nach „alle Gruppen anzeigen“) */
  entries: SlotEntry[];
  /** der eine Unterricht, den ich besuche (falls bestimmbar) */
  attended: SlotEntry | null;
  /** Alternativgruppen ohne getroffene Auswahl (Fremdsprache/Wahlpflicht) */
  unresolvedGroup: GroupCategory | null;
  /** optionale Förderangebote ohne Auswahl */
  optionalOnly: boolean;
  /** Ich habe in diesem Block Unterricht (eine Stunde – Alternativgruppen zählen nur einmal) */
  counts: boolean;
}

export function sortedPeriods(periods: Period[]): Period[] {
  return [...periods].sort((a, b) => a.order - b.order);
}

function buildEntries(date: ISODate | null, weekday: number, period: Period, ctx: TimetableContext): SlotEntry[] {
  const lessons = ctx.lessons.filter((l) => l.weekday === weekday && l.periodId === period.id);
  const changes = date ? ctx.changes.filter((c) => c.date === date && c.periodId === period.id) : [];
  const entries: SlotEntry[] = lessons.map((lesson) => ({
    key: lesson.id,
    lesson,
    change: null,
    subjectId: lesson.subjectId ?? null,
    title: lesson.title,
    teacher: lesson.teacher,
    room: lesson.room,
    membership: membership(lesson, ctx.groups),
    groupCategory: lesson.group?.category ?? null,
    cancelled: false,
    substitution: false,
    roomChanged: false,
    extra: false,
  }));

  const targetsFor = (c: LessonChange): SlotEntry[] => {
    if (c.lessonId) return entries.filter((e) => e.lesson?.id === c.lessonId);
    const mine = entries.filter((e) => e.membership === 'mine' && !e.extra);
    return mine.length ? mine : entries.filter((e) => !e.extra);
  };

  for (const c of changes) {
    if (c.type === 'zusatz') {
      entries.push({
        key: c.id,
        lesson: null,
        change: c,
        subjectId: c.subjectId ?? null,
        title: c.title || 'Zusätzliche Stunde',
        teacher: c.teacher ?? '',
        room: c.room ?? '',
        membership: 'mine',
        groupCategory: null,
        cancelled: false,
        substitution: false,
        roomChanged: false,
        extra: true,
      });
      continue;
    }
    for (const e of targetsFor(c)) {
      e.change = c;
      if (c.type === 'ausfall') e.cancelled = true;
      if (c.type === 'vertretung') {
        e.substitution = true;
        if (c.teacher) {
          e.originalTeacher = e.teacher;
          e.teacher = c.teacher;
        }
        if (c.subjectId) e.subjectId = c.subjectId;
        if (c.title) e.title = c.title;
        if (c.room) {
          e.originalRoom = e.room;
          e.room = c.room;
          e.roomChanged = true;
        }
      }
      if (c.type === 'raum' && c.room) {
        e.originalRoom = e.room;
        e.room = c.room;
        e.roomChanged = true;
      }
    }
  }
  return entries;
}

/** Ein Block an einem Tag (date = null: allgemeiner Wochenplan ohne Änderungen). */
export function resolveSlot(date: ISODate | null, weekday: number, period: Period, ctx: TimetableContext): Slot {
  const all = buildEntries(date, weekday, period, ctx);
  const mine = all.filter((e) => e.membership === 'mine');
  const attended = mine.find((e) => !e.cancelled) ?? mine[0] ?? null;
  const unknownAlt = all.filter((e) => e.membership === 'unknown' && (e.groupCategory === 'language' || e.groupCategory === 'elective'));
  const unresolvedGroup = !attended && unknownAlt.length ? (unknownAlt[0].groupCategory as GroupCategory) : null;
  const optionalOnly = !attended && !unresolvedGroup && all.some((e) => e.membership === 'unknown' && e.groupCategory === 'support');
  const entries = ctx.showAll ? all : all.filter((e) => e.membership !== 'other');
  let counts = false;
  if (attended) counts = !attended.cancelled;
  else if (unresolvedGroup) counts = unknownAlt.some((e) => !e.cancelled);
  return { period, entries, attended, unresolvedGroup, optionalOnly, counts };
}

export function daySlots(date: ISODate, ctx: TimetableContext): Slot[] {
  const wd = weekdayOf(date);
  return sortedPeriods(ctx.periods).map((p) => resolveSlot(date, wd, p, ctx));
}

export function weekdaySlots(weekday: number, ctx: TimetableContext): Slot[] {
  return sortedPeriods(ctx.periods).map((p) => resolveSlot(null, weekday, p, ctx));
}

export function hasTime(p: Period): p is Period & { start: HHMM; end: HHMM } {
  return !!p.start && !!p.end;
}

export interface LiveSlot {
  slot: Slot;
  date: ISODate;
  start: number;
  end: number;
}

export interface LiveStatus {
  today: ISODate;
  day: DayInfo;
  slots: Slot[];
  current: LiveSlot | null;
  next: LiveSlot | null;
  /** In einer Pause zwischen zwei Stunden (bis Zeitpunkt) */
  breakUntil: number | null;
  /** Unterrichtsende heute; known = false, wenn die letzte Stunde keine Uhrzeit hat */
  dayEnd: { time: HHMM | null; known: boolean } | null;
  /** Heutige Stunden ohne bekannte Uhrzeit */
  untimed: Slot[];
  finishedToday: boolean;
}

function timedCounting(slots: Slot[]): (Slot & { period: Period & { start: HHMM; end: HHMM } })[] {
  return slots.filter((s) => s.counts && hasTime(s.period)) as (Slot & { period: Period & { start: HHMM; end: HHMM } })[];
}

/** Live-Status für Dashboard und Stundenplan. Während Ferien/freier Tage gibt es keinen aktuellen Unterricht. */
export function liveStatus(now: number, ctx: TimetableContext, lookaheadDays = 60): LiveStatus {
  const p = zonedParts(now);
  const today = p.date;
  const day = dayInfo(today, ctx.holidays, ctx.events);
  const slots = day.kind === 'school' ? daySlots(today, ctx) : [];
  const timed = timedCounting(slots);
  let current: LiveSlot | null = null;
  let next: LiveSlot | null = null;
  let breakUntil: number | null = null;

  for (const s of timed) {
    const start = minutesOf(s.period.start);
    const end = minutesOf(s.period.end);
    if (p.minutes >= start && p.minutes < end) {
      current = { slot: s, date: today, start: berlinToEpoch(today, s.period.start), end: berlinToEpoch(today, s.period.end) };
    } else if (start > p.minutes && !next) {
      next = { slot: s, date: today, start: berlinToEpoch(today, s.period.start), end: berlinToEpoch(today, s.period.end) };
    }
  }
  const startedToday = timed.some((s) => minutesOf(s.period.start) <= p.minutes);
  if (!current && next && startedToday) breakUntil = next.start;

  if (!next) {
    for (let i = 1; i <= lookaheadDays && !next; i++) {
      const d = addDays(today, i);
      if (dayInfo(d, ctx.holidays, ctx.events).kind !== 'school') continue;
      const first = timedCounting(daySlots(d, ctx))[0];
      if (first) next = { slot: first, date: d, start: berlinToEpoch(d, first.period.start), end: berlinToEpoch(d, first.period.end) };
    }
  }

  const counting = slots.filter((s) => s.counts);
  let dayEnd: LiveStatus['dayEnd'] = null;
  if (counting.length) {
    const last = counting[counting.length - 1];
    dayEnd = last.period.end ? { time: last.period.end, known: true } : { time: null, known: false };
  }
  const lastTimed = timed[timed.length - 1];
  const finishedToday = !!lastTimed && p.minutes >= minutesOf(lastTimed.period.end) && !current;

  return {
    today,
    day,
    slots,
    current,
    next,
    breakUntil,
    dayEnd,
    untimed: counting.filter((s) => !hasTime(s.period)),
    finishedToday,
  };
}

export interface BreakInfo {
  after: Period;
  before: Period;
  start: HHMM;
  end: HHMM;
  minutes: number;
}

/** Pausen zwischen aufeinanderfolgenden Blöcken mit bekannten Zeiten. */
export function breaks(periods: Period[]): BreakInfo[] {
  const timed = sortedPeriods(periods).filter(hasTime);
  const out: BreakInfo[] = [];
  for (let i = 1; i < timed.length; i++) {
    const a = timed[i - 1];
    const b = timed[i];
    const gap = minutesOf(b.start as HHMM) - minutesOf(a.end as HHMM);
    if (gap > 0) out.push({ after: a, before: b, start: a.end as HHMM, end: b.start as HHMM, minutes: gap });
  }
  return out;
}

export function periodMinutes(p: Period): number | null {
  if (!hasTime(p)) return null;
  return minutesOf(p.end) - minutesOf(p.start);
}

export interface GroupOption {
  option: string;
  category: GroupCategory;
  label: string;
  subjectId: ID | null;
  detail: string;
  lessons: Lesson[];
}

/** Gruppen-Optionen werden aus dem Stundenplan abgeleitet (bleiben bei Änderungen aktuell). */
export function groupOptions(lessons: Lesson[], category: GroupCategory): GroupOption[] {
  const map = new Map<string, Lesson[]>();
  for (const l of lessons) {
    if (l.group?.category !== category) continue;
    const list = map.get(l.group.option) ?? [];
    list.push(l);
    map.set(l.group.option, list);
  }
  return [...map.entries()].map(([option, ls]) => {
    const sorted = [...ls].sort((a, b) => a.weekday - b.weekday);
    const teachers = [...new Set(sorted.map((l) => l.teacher).filter(Boolean))].join(', ');
    const rooms = [...new Set(sorted.map((l) => l.room).filter(Boolean))].join(', ');
    return {
      option,
      category,
      label: sorted[0].title,
      subjectId: sorted[0].subjectId ?? null,
      detail: [teachers, rooms].filter(Boolean).join(' · '),
      lessons: sorted,
    };
  });
}

export interface SubjectTime {
  subjectId: ID | null;
  label: string;
  lessons: number;
  minutes: number;
  unknownLessons: number;
}

/** Wöchentliche Unterrichtszeit je Fach im persönlichen Plan (Alternativgruppen zählen einmal). */
export function weeklyTimeBySubject(ctx: TimetableContext): SubjectTime[] {
  const map = new Map<string, SubjectTime>();
  for (let wd = 1; wd <= 5; wd++) {
    for (const slot of weekdaySlots(wd, ctx)) {
      if (!slot.counts) continue;
      const key = slot.attended ? slot.attended.subjectId ?? `title:${slot.attended.title}` : `group:${slot.unresolvedGroup}`;
      const label = slot.attended
        ? slot.attended.title
        : slot.unresolvedGroup === 'language'
          ? 'Fremdsprache (nicht gewählt)'
          : 'Wahlpflicht (nicht gewählt)';
      const row = map.get(key) ?? { subjectId: slot.attended?.subjectId ?? null, label, lessons: 0, minutes: 0, unknownLessons: 0 };
      row.lessons += 1;
      const min = periodMinutes(slot.period);
      if (min == null) row.unknownLessons += 1;
      else row.minutes += min;
      map.set(key, row);
    }
  }
  return [...map.values()].sort((a, b) => b.minutes - a.minutes);
}

/** Nächster Schultag (ab morgen), an dem das Fach in meinem Plan vorkommt. */
export function nextLessonDate(subjectId: ID, from: ISODate, ctx: TimetableContext, limit = 60): ISODate | null {
  for (let i = 1; i <= limit; i++) {
    const d = addDays(from, i);
    if (dayInfo(d, ctx.holidays, ctx.events).kind !== 'school') continue;
    if (daySlots(d, ctx).some((s) => s.counts && s.attended?.subjectId === subjectId)) return d;
  }
  return null;
}

/** Wochentage, an denen ein Fach regulär stattfindet. */
export function weekdaysOfSubject(subjectId: ID, ctx: TimetableContext): number[] {
  const days = new Set<number>();
  for (let wd = 1; wd <= 5; wd++) if (weekdaySlots(wd, ctx).some((s) => s.attended?.subjectId === subjectId)) days.add(wd);
  return [...days];
}
