// Zentrale Datentypen von School Hub.
// Datumswerte ohne Uhrzeit werden als ISO-Datum 'YYYY-MM-DD' (Kalendertag in Europe/Berlin) gespeichert,
// Uhrzeiten als 'HH:MM'. Zeitstempel (createdAt etc.) sind ISO-8601-Strings in UTC.

export type ID = string;
export type ISODate = string;
export type HHMM = string;

export type AssessmentType =
  | 'klassenarbeit'
  | 'test'
  | 'muendlich'
  | 'vortrag'
  | 'praesentation'
  | 'projekt'
  | 'hausaufgabe'
  | 'praktisch'
  | 'sonstige';

export type SubjectKind = 'regular' | 'language' | 'elective' | 'support' | 'other';

export interface Subject {
  id: ID;
  name: string;
  short: string;
  color: string;
  icon: string;
  kind: SubjectKind;
  /** Fach wird benotet */
  graded: boolean;
  /** Fach wird von mir belegt */
  enrolled: boolean;
  archived: boolean;
  /** Gewicht im Gesamtdurchschnitt (Standard 1) */
  weight: number;
  /** Persönliches Notenziel für dieses Fach */
  target?: number | null;
  /** Fachspezifische Gewichtungen je Leistungsart (überschreiben die globalen) */
  typeWeights?: Partial<Record<AssessmentType, number>>;
  order: number;
  builtIn?: boolean;
}

export interface Grade {
  id: ID;
  subjectId: ID;
  /** Numerischer Notenwert 1,0 – 6,0 (nach Plus/Minus-Umrechnung) */
  value: number;
  /** Eingabe, wie sie angezeigt wird, z. B. "2+", "3", "2,5" */
  raw: string;
  date: ISODate;
  title: string;
  topic?: string;
  type: AssessmentType;
  /** Individuelle Gewichtung; leer = Standardgewichtung der Leistungsart */
  weight?: number | null;
  points?: number | null;
  maxPoints?: number | null;
  note?: string;
  termId: ID;
  examId?: ID | null;
  createdAt: string;
  updatedAt: string;
}

export interface Term {
  id: ID;
  schoolYear: string;
  half: 1 | 2;
  start: ISODate;
  end: ISODate;
}

export type CardCategory = 'stoerung' | 'unfreundlich' | 'laut' | 'regeln' | 'geraet' | 'rauchen' | 'sonstiges';

export interface YellowCard {
  id: ID;
  date: ISODate;
  time?: HHMM | null;
  reason: string;
  category: CardCategory;
  subjectId?: ID | null;
  teacher?: string;
  description?: string;
  note?: string;
  termId: ID;
  createdAt: string;
  updatedAt: string;
}

export type HolidayType = 'herbst' | 'weihnachten' | 'winter' | 'ostern' | 'pfingsten' | 'sommer' | 'frei';

export interface Holiday {
  id: ID;
  type: HolidayType;
  name: string;
  start: ISODate;
  /** letzter Ferientag (inklusive) */
  end: ISODate;
  schoolYear: string;
  source: 'official' | 'manual';
  note?: string;
}

/** Dokumentierte Entscheidung nach den Ferien: 0, 1 oder 2 Karten wurden entfernt. */
export interface CardRemoval {
  id: ID;
  holidayId: ID;
  holidayType: HolidayType;
  holidayName: string;
  count: 0 | 1 | 2;
  date: ISODate;
  note?: string;
  createdAt: string;
  undoneAt?: string | null;
}

export type MeasureLevel = 3 | 5 | 8 | 10;
export type MeasureStatus = 'offen' | 'begonnen' | 'abgeschlossen';
/** auto = erstmals erreicht; pending/confirmed/dismissed = erneut erreicht nach Kartenabbau */
export type MeasureDecision = 'auto' | 'pending' | 'confirmed' | 'dismissed';

export interface MeasureRecord {
  id: ID;
  level: MeasureLevel;
  occurrence: number;
  reachedAt: ISODate;
  triggerCardId?: ID | null;
  status: MeasureStatus;
  decision: MeasureDecision;
  startedAt?: ISODate | null;
  completedAt?: ISODate | null;
  note?: string;
  /** Auslösende Karte existiert nicht mehr – Eintrag bleibt zur Dokumentation erhalten */
  stale?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type JokerType = 'klassenarbeit' | 'test';

export interface JokerUsage {
  id: ID;
  type: JokerType;
  termId: ID;
  subjectId: ID;
  title: string;
  originalDate: ISODate;
  usedAt: ISODate;
  makeupDate?: ISODate | null;
  makeupTime?: HHMM | null;
  note?: string;
  examId?: ID | null;
  revokedAt?: string | null;
  revokeNote?: string;
  createdAt: string;
  updatedAt: string;
}

export type HomeworkStatus = 'offen' | 'in_bearbeitung' | 'erledigt';
export type EffectiveHomeworkStatus = HomeworkStatus | 'ueberfaellig';
export type Priority = 'niedrig' | 'mittel' | 'hoch';

export interface Homework {
  id: ID;
  subjectId: ID;
  title: string;
  description?: string;
  dueDate: ISODate;
  priority: Priority;
  estimatedMinutes?: number | null;
  status: HomeworkStatus;
  completedAt?: string | null;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export type ExamType = 'klassenarbeit' | 'test';

export interface ChecklistItem {
  id: ID;
  text: string;
  done: boolean;
}

export interface Exam {
  id: ID;
  subjectId: ID;
  type: ExamType;
  date: ISODate;
  time?: HHMM | null;
  title: string;
  topic?: string;
  material?: string;
  checklist: ChecklistItem[];
  /** Lernfortschritt in Prozent, falls keine Checkliste genutzt wird */
  manualProgress?: number | null;
  targetGrade?: number | null;
  resultRaw?: string | null;
  resultValue?: number | null;
  makeupDate?: ISODate | null;
  makeupTime?: HHMM | null;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export type EventCategory = 'termin' | 'erinnerung' | 'veranstaltung' | 'unterrichtsfrei';

export interface CalendarEvent {
  id: ID;
  title: string;
  date: ISODate;
  endDate?: ISODate | null;
  allDay: boolean;
  time?: HHMM | null;
  endTime?: HHMM | null;
  category: EventCategory;
  note?: string;
  /** Minuten vor Beginn für eine lokale Erinnerung (null = keine) */
  reminderMinutes?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface Rule {
  id: ID;
  text: string;
  official: boolean;
  order: number;
  createdAt: string;
}

export type GoalKind =
  | 'overall_average'
  | 'subject_average'
  | 'no_cards'
  | 'homework_week'
  | 'exam_prepared'
  | 'good_streak'
  | 'custom';

export interface Goal {
  id: ID;
  title: string;
  kind: GoalKind;
  /** Zielwert: Durchschnitt, Tage, Anzahl … je nach Art */
  target?: number | null;
  subjectId?: ID | null;
  examId?: ID | null;
  scope?: 'term' | 'year' | 'all';
  /** Ausgangswert beim Anlegen (für den Fortschrittsbalken bei Durchschnittszielen) */
  baseline?: number | null;
  customProgress?: number | null;
  customDone?: boolean;
  deadline?: ISODate | null;
  achievedAt?: string | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Achievement {
  /** Schlüssel der Auszeichnung */
  id: string;
  earnedAt: string;
  detail?: string;
}

export interface Period {
  id: ID;
  label: string;
  start?: HHMM | null;
  end?: HHMM | null;
  /** Anzahl Unterrichtseinheiten à 45 Minuten, falls bekannt */
  units?: number | null;
  order: number;
  note?: string;
}

export type GroupCategory = 'language' | 'elective' | 'support';

export interface Lesson {
  id: ID;
  /** 1 = Montag … 5 = Freitag */
  weekday: number;
  periodId: ID;
  subjectId?: ID | null;
  title: string;
  teacher: string;
  room: string;
  group?: { category: GroupCategory; option: string } | null;
  note?: string;
}

export type LessonChangeType = 'ausfall' | 'vertretung' | 'raum' | 'zusatz';

export interface LessonChange {
  id: ID;
  date: ISODate;
  periodId: ID;
  lessonId?: ID | null;
  type: LessonChangeType;
  subjectId?: ID | null;
  title?: string;
  teacher?: string;
  room?: string;
  note?: string;
  createdAt: string;
}

export interface ReminderLog {
  id: string;
  firedAt: string;
}

export type ThemeMode = 'system' | 'light' | 'dark';
export type AccentKey = 'indigo' | 'blue' | 'violet' | 'emerald' | 'teal' | 'amber' | 'rose' | 'graphite';

export interface GradingSettings {
  typeWeights: Record<AssessmentType, number>;
  /** subjects = Mittel der Fachdurchschnitte (Standard), grades = über alle Einzelnoten */
  overallMode: 'subjects' | 'grades';
  /** combined = alle Noten des Schuljahres, terms = gewichtetes Mittel der Halbjahre */
  yearMode: 'combined' | 'terms';
  yearTermWeights: [number, number];
  plusMinus: { enabled: boolean; plus: number; minus: number };
  allowDecimals: boolean;
  /** Ab dieser Note (inklusive) gilt eine Note als „gut“ – für Serien und Auszeichnungen */
  goodThreshold: number;
  overallTarget: number | null;
}

export interface Settings {
  id: 'settings';
  profile: {
    name: string;
    className: string;
    school: string;
    avatar: { kind: 'initials' | 'emoji' | 'image'; value: string };
  };
  terms: Term[];
  /** Manuell festgelegtes aktuelles Halbjahr (null = automatisch nach Datum) */
  termOverride: ID | null;
  groups: {
    language: string | null;
    elective: string | null;
    electiveName: string;
    /** null = noch nicht festgelegt */
    support: string[] | null;
  };
  showAllGroups: boolean;
  grading: GradingSettings;
  appearance: { theme: ThemeMode; accent: AccentKey; reduceMotion: boolean };
  reminders: { enabled: boolean; homework: boolean; exams: boolean; events: boolean; examDaysBefore: number };
  onboarded: boolean;
  trackingStart: ISODate;
  lastExportAt: string | null;
  schemaVersion: number;
}

export interface AppData {
  subjects: Subject[];
  grades: Grade[];
  cards: YellowCard[];
  cardRemovals: CardRemoval[];
  measures: MeasureRecord[];
  jokers: JokerUsage[];
  homework: Homework[];
  exams: Exam[];
  events: CalendarEvent[];
  holidays: Holiday[];
  rules: Rule[];
  goals: Goal[];
  achievements: Achievement[];
  periods: Period[];
  lessons: Lesson[];
  lessonChanges: LessonChange[];
  reminderLog: ReminderLog[];
  settings: Settings;
}

export const COLLECTIONS = [
  'subjects',
  'grades',
  'cards',
  'cardRemovals',
  'measures',
  'jokers',
  'homework',
  'exams',
  'events',
  'holidays',
  'rules',
  'goals',
  'achievements',
  'periods',
  'lessons',
  'lessonChanges',
  'reminderLog',
] as const;

export type CollectionName = (typeof COLLECTIONS)[number];

export type EntityOf<C extends CollectionName> = AppData[C][number];
