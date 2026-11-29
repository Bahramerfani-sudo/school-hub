import { DEFAULT_TYPE_WEIGHTS, OFFICIAL_RULES, SCHEMA_VERSION } from './constants';
import type { AppData, Holiday, Lesson, Period, Rule, Settings, Subject, Term } from './types';

/**
 * Offizielle Ferientermine für allgemein bildende Schulen in Mecklenburg-Vorpommern.
 * Quelle: Landesportal M-V „Ferientermine“ (land-mv.de/seite/ferientermine),
 * übereinstimmend mit dem KMK-Ferienkalender 2026/27 und 2027/28 (Stand 09.10.2025).
 * Weitere Jahre können in den Einstellungen ergänzt werden.
 */
export const OFFICIAL_HOLIDAYS_MV: Holiday[] = [
  h('so-2026', 'sommer', 'Sommerferien 2026', '2026-07-13', '2026-08-22', '2025/26'),
  h('he-2026', 'herbst', 'Herbstferien 2026', '2026-10-15', '2026-10-24', '2026/27'),
  h('we-2026', 'weihnachten', 'Weihnachtsferien 2026/27', '2026-12-21', '2027-01-02', '2026/27'),
  h('wi-2027', 'winter', 'Winterferien 2027', '2027-02-08', '2027-02-19', '2026/27'),
  h('os-2027', 'ostern', 'Osterferien 2027', '2027-03-24', '2027-04-02', '2026/27'),
  h('fr-2027-05-07', 'frei', 'Zusätzlicher Ferientag', '2027-05-07', '2027-05-07', '2026/27'),
  h('pf-2027', 'pfingsten', 'Pfingstferien 2027', '2027-05-14', '2027-05-18', '2026/27'),
  h('so-2027', 'sommer', 'Sommerferien 2027', '2027-07-05', '2027-08-14', '2026/27'),
  h('he-2027', 'herbst', 'Herbstferien 2027', '2027-10-14', '2027-10-23', '2027/28'),
  h('we-2027', 'weihnachten', 'Weihnachtsferien 2027/28', '2027-12-22', '2028-01-04', '2027/28'),
  h('wi-2028', 'winter', 'Winterferien 2028', '2028-02-05', '2028-02-17', '2027/28'),
  h('fr-2028-02-18', 'frei', 'Schulfreier Brückentag', '2028-02-18', '2028-02-18', '2027/28'),
  h('os-2028', 'ostern', 'Osterferien 2028', '2028-04-12', '2028-04-21', '2027/28'),
  h('fr-2028-05-26', 'frei', 'Zusätzlicher Ferientag', '2028-05-26', '2028-05-26', '2027/28'),
  h('pf-2028', 'pfingsten', 'Pfingstferien 2028', '2028-06-02', '2028-06-06', '2027/28'),
  h('so-2028', 'sommer', 'Sommerferien 2028', '2028-06-26', '2028-08-05', '2027/28'),
];

function h(id: string, type: Holiday['type'], name: string, start: string, end: string, schoolYear: string): Holiday {
  return { id, type, name, start, end, schoolYear, source: 'official' };
}

/**
 * Standard-Halbjahresgrenzen: Wechsel zu Beginn der Winterferien.
 * Keine offizielle Festlegung – in den Einstellungen anpassbar.
 */
export const DEFAULT_TERMS: Term[] = [
  { id: '2026-27-1', schoolYear: '2026/27', half: 1, start: '2026-08-24', end: '2027-02-07' },
  { id: '2026-27-2', schoolYear: '2026/27', half: 2, start: '2027-02-08', end: '2027-08-15' },
  { id: '2027-28-1', schoolYear: '2027/28', half: 1, start: '2027-08-16', end: '2028-02-04' },
  { id: '2027-28-2', schoolYear: '2027/28', half: 2, start: '2028-02-05', end: '2028-08-06' },
];

export const DEFAULT_PERIODS: Period[] = [
  { id: 'p0', label: '0. Block', start: null, end: null, units: null, order: 0, note: 'Uhrzeit nicht bekannt' },
  { id: 'p1', label: '1. Block', start: '08:15', end: '09:45', units: 2, order: 1 },
  { id: 'p2', label: '2. Block', start: '10:05', end: '11:35', units: 2, order: 2 },
  { id: 'p3', label: '3. Block', start: '11:50', end: '12:35', units: 1, order: 3, note: 'ILZ' },
  { id: 'p4', label: '4. Block', start: '13:35', end: '14:20', units: 1, order: 4, note: 'Laut sichtbarem Ausschnitt des Stundenplans' },
];

type SubjectSeed = [id: string, name: string, short: string, color: string, icon: string, kind: Subject['kind'], graded: boolean, enrolled: boolean];

const SUBJECT_SEEDS: SubjectSeed[] = [
  ['de', 'Deutsch', 'De', '#e54d2e', 'book-open', 'regular', true, true],
  ['ma', 'Mathematik', 'Ma', '#3e63dd', 'sigma', 'regular', true, true],
  ['en', 'Englisch', 'En', '#0090ff', 'languages', 'regular', true, true],
  ['bio', 'Biologie', 'Bio', '#46a758', 'leaf', 'regular', true, true],
  ['phy', 'Physik', 'Ph', '#8e4ec6', 'atom', 'regular', true, true],
  ['che', 'Chemie', 'Ch', '#12a594', 'flask', 'regular', true, true],
  ['ge', 'Geschichte', 'Ge', '#a18072', 'landmark', 'regular', true, true],
  ['inf', 'Informatik', 'Inf', '#6e56cf', 'code', 'regular', true, true],
  ['ku', 'Kunst', 'Ku', '#d6409f', 'palette', 'regular', true, true],
  ['sp', 'Sport', 'Sp', '#f76b15', 'dumbbell', 'regular', true, true],
  ['awt', 'AWT', 'AWT', '#978365', 'wrench', 'regular', true, true],
  ['frz', 'Französisch', 'Frz', '#00a2c7', 'message', 'language', true, false],
  ['lat', 'Latein', 'La', '#ad7f58', 'columns', 'language', true, false],
  ['spa', 'Spanisch', 'Spa', '#e2a336', 'sun', 'language', true, false],
  ['wpu', 'Wahlpflichtunterricht', 'WPU', '#ab4aba', 'puzzle', 'elective', true, true],
  ['ilz', 'ILZ', 'ILZ', '#8b8d98', 'hourglass', 'other', false, true],
  ['klara', 'Klara', 'Kl', '#5eb1ef', 'users', 'other', false, true],
  ['foe', 'Förderunterricht', 'Fö', '#8db654', 'sprout', 'support', false, true],
];

export function seedSubjects(): Subject[] {
  return SUBJECT_SEEDS.map(([id, name, short, color, icon, kind, graded, enrolled], order) => ({
    id,
    name,
    short,
    color,
    icon,
    kind,
    graded,
    enrolled,
    archived: false,
    weight: 1,
    target: null,
    order,
    builtIn: true,
  }));
}

type LessonSeed = [weekday: number, period: string, subjectId: string, title: string, teacher: string, room: string, group?: Lesson['group']];

const L = (category: 'language' | 'elective' | 'support', option: string) => ({ category, option });

const LESSON_SEEDS: LessonSeed[] = [
  // Montag
  [1, 'p0', 'foe', 'MaFö', 'RHZ', 'OS3', L('support', 'mafoe')],
  [1, 'p1', 'de', 'Deutsch', 'OS', 'KR8b'],
  [1, 'p2', 'inf', 'Informatik', 'VO', 'InfoR'],
  [1, 'p3', 'ilz', 'ILZ2', 'HER', 'KR8b'],
  [1, 'p4', 'wpu', 'WPMu1', 'ENDT', 'KR7b', L('elective', 'wpmu1')],
  [1, 'p4', 'wpu', 'WPMu4', 'TR', 'KR7a', L('elective', 'wpmu4')],
  [1, 'p4', 'wpu', 'WPMu5', 'VOI', 'OS5', L('elective', 'wpmu5')],
  [1, 'p4', 'wpu', 'WPMu6', 'WE', 'MuR', L('elective', 'wpmu6')],
  // Dienstag
  [2, 'p0', 'foe', 'DeFö', 'FOL', 'Ku2', L('support', 'defoe')],
  [2, 'p1', 'bio', 'Biologie', 'SEG', 'BioR'],
  [2, 'p2', 'en', 'Englisch', 'HER', 'KR8b'],
  [2, 'p3', 'frz', 'Französisch', 'END', 'KR8a', L('language', 'frz')],
  [2, 'p3', 'lat', 'Latein', 'MÖH', 'SR', L('language', 'lat')],
  [2, 'p3', 'spa', 'Spanisch 1', 'HER', 'KR8b', L('language', 'spa1')],
  [2, 'p3', 'spa', 'Spanisch 2', 'JI', 'KR8c', L('language', 'spa2')],
  [2, 'p4', 'awt', 'AWT', 'TRU', 'KR8b'],
  // Mittwoch
  [3, 'p0', 'foe', 'EnFö', 'VOI', 'Ku2', L('support', 'enfoe')],
  [3, 'p1', 'en', 'Englisch', 'HER', 'KR8b'],
  [3, 'p2', 'ma', 'Mathematik', 'WA', 'KR8b'],
  [3, 'p3', 'ilz', 'ILZ1', 'WEI', 'KR8b'],
  [3, 'p4', 'sp', 'Sport', 'BERN', 'Spo1'],
  // Donnerstag (0. Block: kein Unterricht eingetragen)
  [4, 'p1', 'ku', 'Kunst', 'VOß', 'Ku1'],
  [4, 'p2', 'ma', 'Mathematik', 'WA', 'KR8b'],
  [4, 'p3', 'de', 'Deutsch', 'OS', 'KR8b'],
  [4, 'p4', 'ge', 'Geschichte', 'MÖH', 'KR8b'],
  // Freitag
  [5, 'p0', 'foe', 'FrzFö', 'END', 'InfoR', L('support', 'frzfoe')],
  [5, 'p0', 'foe', 'LaFö', 'MÖH', 'OS2', L('support', 'lafoe')],
  [5, 'p0', 'foe', 'SpaFö', 'JI', 'Ku2', L('support', 'spafoe')],
  [5, 'p1', 'phy', 'Physik', 'WUN', 'PhR'],
  [5, 'p2', 'frz', 'Französisch', 'END', 'KR8a', L('language', 'frz')],
  [5, 'p2', 'lat', 'Latein', 'MÖH', 'SR', L('language', 'lat')],
  [5, 'p2', 'spa', 'Spanisch 1', 'HER', 'KR8b', L('language', 'spa1')],
  [5, 'p2', 'spa', 'Spanisch 2', 'JI', 'KR8c', L('language', 'spa2')],
  [5, 'p3', 'klara', 'Klara', 'HER, WA', 'KR8b'],
  [5, 'p4', 'che', 'Chemie', 'WOL, SIE', 'ChR'],
];

export function seedLessons(): Lesson[] {
  return LESSON_SEEDS.map(([weekday, periodId, subjectId, title, teacher, room, group], i) => ({
    id: `l${weekday}-${periodId}-${i}`,
    weekday,
    periodId,
    subjectId,
    title,
    teacher,
    room,
    group: group ?? null,
  }));
}

export function seedRules(nowTs: string): Rule[] {
  return OFFICIAL_RULES.map((text, i) => ({ id: `rule-${i + 1}`, text, official: true, order: i, createdAt: nowTs }));
}

export function defaultSettings(today: string): Settings {
  return {
    id: 'settings',
    profile: { name: '', className: '', school: '', avatar: { kind: 'initials', value: '' } },
    terms: DEFAULT_TERMS.map((t) => ({ ...t })),
    termOverride: null,
    groups: { language: null, elective: null, electiveName: '', support: null },
    showAllGroups: false,
    grading: {
      typeWeights: { ...DEFAULT_TYPE_WEIGHTS },
      overallMode: 'subjects',
      yearMode: 'combined',
      yearTermWeights: [1, 1],
      plusMinus: { enabled: false, plus: 0.25, minus: 0.25 },
      allowDecimals: true,
      goodThreshold: 2.5,
      overallTarget: null,
    },
    appearance: { theme: 'system', accent: 'blue', reduceMotion: false },
    reminders: { enabled: false, homework: true, exams: true, events: true, examDaysBefore: 1 },
    onboarded: false,
    trackingStart: today,
    lastExportAt: null,
    schemaVersion: SCHEMA_VERSION,
  };
}

/** Startzustand: Stundenplan, Fächer, Regeln und Ferien eingerichtet – Noten, Karten und Joker leer. */
export function createInitialData(today: string, nowTs: string): AppData {
  return {
    subjects: seedSubjects(),
    grades: [],
    cards: [],
    cardRemovals: [],
    measures: [],
    jokers: [],
    homework: [],
    exams: [],
    events: [],
    holidays: OFFICIAL_HOLIDAYS_MV.map((x) => ({ ...x })),
    rules: seedRules(nowTs),
    goals: [],
    achievements: [],
    periods: DEFAULT_PERIODS.map((p) => ({ ...p })),
    lessons: seedLessons(),
    lessonChanges: [],
    reminderLog: [],
    settings: defaultSettings(today),
  };
}
