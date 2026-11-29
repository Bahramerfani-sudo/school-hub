import type {
  AccentKey,
  AssessmentType,
  CardCategory,
  EventCategory,
  ExamType,
  HolidayType,
  JokerType,
  LessonChangeType,
  MeasureLevel,
  MeasureStatus,
  Priority,
} from './types';

export const APP_NAME = 'School Hub';
export const SCHEMA_VERSION = 1;

export const ASSESSMENT_TYPES: { id: AssessmentType; label: string; short: string }[] = [
  { id: 'klassenarbeit', label: 'Klassenarbeit', short: 'KA' },
  { id: 'test', label: 'Test', short: 'Test' },
  { id: 'muendlich', label: 'Mündliche Mitarbeit', short: 'Mdl.' },
  { id: 'vortrag', label: 'Vortrag', short: 'Vortr.' },
  { id: 'praesentation', label: 'Präsentation', short: 'Präs.' },
  { id: 'projekt', label: 'Projekt', short: 'Proj.' },
  { id: 'hausaufgabe', label: 'Hausaufgabe', short: 'HA' },
  { id: 'praktisch', label: 'Praktische Leistung', short: 'Prakt.' },
  { id: 'sonstige', label: 'Sonstige Leistung', short: 'Sonst.' },
];

export const ASSESSMENT_LABEL: Record<AssessmentType, string> = Object.fromEntries(
  ASSESSMENT_TYPES.map((t) => [t.id, t.label]),
) as Record<AssessmentType, string>;

export const DEFAULT_TYPE_WEIGHTS: Record<AssessmentType, number> = {
  klassenarbeit: 1,
  test: 1,
  muendlich: 1,
  vortrag: 1,
  praesentation: 1,
  projekt: 1,
  hausaufgabe: 1,
  praktisch: 1,
  sonstige: 1,
};

export const EXAM_TYPE_LABEL: Record<ExamType, string> = { klassenarbeit: 'Klassenarbeit', test: 'Test' };
export const JOKER_TYPE_LABEL: Record<JokerType, string> = { klassenarbeit: 'Klassenarbeits-Joker', test: 'Test-Joker' };

export const CARD_CATEGORIES: { id: CardCategory; label: string }[] = [
  { id: 'stoerung', label: 'Unterrichtsstörung' },
  { id: 'unfreundlich', label: 'Unfreundliches Verhalten' },
  { id: 'laut', label: 'Zu lautes Verhalten' },
  { id: 'regeln', label: 'Missachtung von Schulregeln' },
  { id: 'geraet', label: 'Unerlaubte Tablet- oder Handynutzung' },
  { id: 'rauchen', label: 'Rauchen' },
  { id: 'sonstiges', label: 'Sonstiger Regelverstoß' },
];

export const CARD_CATEGORY_LABEL: Record<CardCategory, string> = Object.fromEntries(
  CARD_CATEGORIES.map((c) => [c.id, c.label]),
) as Record<CardCategory, string>;

/** Offizielle Maßnahmenstufen – exakt wie vorgegeben, keine zusätzlichen Stufen. */
export const MEASURE_LEVELS: MeasureLevel[] = [3, 5, 8, 10];

export const MEASURES: Record<MeasureLevel, { title: string; text: string }> = {
  3: {
    title: 'Dienst für eine Woche',
    text: 'Eine Woche lang muss ein Dienst verrichtet werden, beispielsweise Tische wischen in der Mensa.',
  },
  5: {
    title: 'Gespräch mit den Eltern',
    text: 'Die Eltern werden zu einem Gespräch in die Schule eingeladen. Weitere Maßnahmen werden besprochen.',
  },
  8: {
    title: 'Schriftliche Missbilligung',
    text: 'Eine schriftliche Missbilligung wird durch die Schulleitung ausgesprochen.',
  },
  10: {
    title: 'Schriftlicher Verweis',
    text: 'Der Schüler oder die Schülerin erhält einen schriftlichen Verweis.',
  },
};

export const MEASURE_STATUS_LABEL: Record<MeasureStatus, string> = {
  offen: 'Offen',
  begonnen: 'Begonnen',
  abgeschlossen: 'Abgeschlossen',
};

/** Nach diesen Ferien können ein bis zwei gelbe Karten gelöscht werden. Sommerferien bewusst nicht. */
export const REMOVAL_HOLIDAY_TYPES: HolidayType[] = ['herbst', 'weihnachten', 'winter', 'ostern'];

export const HOLIDAY_TYPES: { id: HolidayType; label: string }[] = [
  { id: 'herbst', label: 'Herbstferien' },
  { id: 'weihnachten', label: 'Weihnachtsferien' },
  { id: 'winter', label: 'Winterferien' },
  { id: 'ostern', label: 'Osterferien' },
  { id: 'pfingsten', label: 'Pfingstferien' },
  { id: 'sommer', label: 'Sommerferien' },
  { id: 'frei', label: 'Unterrichtsfreier Tag' },
];

export const HOLIDAY_LABEL: Record<HolidayType, string> = Object.fromEntries(
  HOLIDAY_TYPES.map((h) => [h.id, h.label]),
) as Record<HolidayType, string>;

export const SCHOOL_MOTTO = ['Friedlich.', 'Freundlich.', 'Leise.', 'Langsam.'];

export const OFFICIAL_RULES = [
  'Rauchen ist generell verboten.',
  'Das Pausengelände darf grundsätzlich nicht mit motorisierten Fahrzeugen befahren werden.',
  'Bei einem Regelverstoß kann eine gelbe Karte eingetragen werden.',
];

export const HOLIDAY_RULE_TEXT =
  'Nach den Herbst-, Weihnachts-, Winter- und Osterferien können jeweils ein bis zwei gelbe Karten gelöscht werden.';

export const PRIORITY_LABEL: Record<Priority, string> = { niedrig: 'Niedrig', mittel: 'Mittel', hoch: 'Hoch' };

export const HOMEWORK_STATUS_LABEL = {
  offen: 'Offen',
  in_bearbeitung: 'In Bearbeitung',
  erledigt: 'Erledigt',
  ueberfaellig: 'Überfällig',
} as const;

export const EVENT_CATEGORY_LABEL: Record<EventCategory, string> = {
  termin: 'Termin',
  erinnerung: 'Persönliche Erinnerung',
  veranstaltung: 'Schulveranstaltung',
  unterrichtsfrei: 'Unterrichtsfreier Tag',
};

export const LESSON_CHANGE_LABEL: Record<LessonChangeType, string> = {
  ausfall: 'Ausfall',
  vertretung: 'Vertretung',
  raum: 'Raumänderung',
  zusatz: 'Zusätzliche Stunde',
};

export const GROUP_CATEGORY_LABEL = {
  language: 'Fremdsprache',
  elective: 'Wahlpflichtkurs',
  support: 'Förderunterricht',
} as const;

export const ACCENTS: { id: AccentKey; label: string; hex: string }[] = [
  { id: 'blue', label: 'Königsblau', hex: '#2f55e4' },
  { id: 'indigo', label: 'Indigo', hex: '#5b5bd6' },
  { id: 'violet', label: 'Violett', hex: '#8e4ec6' },
  { id: 'emerald', label: 'Tafelgrün', hex: '#187a53' },
  { id: 'teal', label: 'Petrol', hex: '#0e7c86' },
  { id: 'amber', label: 'Bernstein', hex: '#a86200' },
  { id: 'rose', label: 'Koralle', hex: '#c93a56' },
  { id: 'graphite', label: 'Graphit', hex: '#3f4350' },
];

export const SUBJECT_COLORS = [
  '#e54d2e',
  '#3e63dd',
  '#0090ff',
  '#46a758',
  '#8e4ec6',
  '#12a594',
  '#a18072',
  '#6e56cf',
  '#d6409f',
  '#f76b15',
  '#978365',
  '#00a2c7',
  '#ad7f58',
  '#e2a336',
  '#ab4aba',
  '#8b8d98',
  '#5eb1ef',
  '#8db654',
];
