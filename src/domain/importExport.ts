import { ASSESSMENT_LABEL, ASSESSMENT_TYPES, CARD_CATEGORIES, CARD_CATEGORY_LABEL, HOLIDAY_TYPES, MEASURE_LEVELS, SCHEMA_VERSION } from './constants';
import { isValidISODate } from './dates';
import { formatNumber, termLabel } from './grades';
import { defaultSettings } from './seed';
import { COLLECTIONS, type AppData, type CollectionName, type Settings } from './types';

export const EXPORT_APP_ID = 'school-hub';

export interface ExportFile {
  app: typeof EXPORT_APP_ID;
  version: number;
  exportedAt: string;
  mode: 'real' | 'demo';
  data: AppData;
}

export function buildExport(data: AppData, mode: 'real' | 'demo', nowTs: string): ExportFile {
  return { app: EXPORT_APP_ID, version: SCHEMA_VERSION, exportedAt: nowTs, mode, data };
}

type FieldType = 'string' | 'number' | 'boolean' | 'date' | 'array' | 'object';
type FieldSpec = { type: FieldType; optional?: boolean; nullable?: boolean };
type Schema = Record<string, FieldSpec>;

const s = (type: FieldType, optional = false, nullable = false): FieldSpec => ({ type, optional, nullable });
const opt = (type: FieldType): FieldSpec => s(type, true, true);

const SCHEMAS: Record<CollectionName, Schema> = {
  subjects: { id: s('string'), name: s('string'), short: s('string'), color: s('string'), icon: s('string'), kind: s('string'), graded: s('boolean'), enrolled: s('boolean'), archived: s('boolean'), weight: s('number'), order: s('number'), target: opt('number'), typeWeights: opt('object') },
  grades: { id: s('string'), subjectId: s('string'), value: s('number'), raw: s('string'), date: s('date'), title: s('string'), type: s('string'), termId: s('string'), createdAt: s('string'), updatedAt: s('string'), weight: opt('number'), points: opt('number'), maxPoints: opt('number'), topic: opt('string'), note: opt('string'), examId: opt('string') },
  cards: { id: s('string'), date: s('date'), reason: s('string'), category: s('string'), termId: s('string'), createdAt: s('string'), updatedAt: s('string'), time: opt('string'), subjectId: opt('string'), teacher: opt('string'), description: opt('string'), note: opt('string') },
  cardRemovals: { id: s('string'), holidayId: s('string'), holidayType: s('string'), holidayName: s('string'), count: s('number'), date: s('date'), createdAt: s('string'), undoneAt: opt('string'), note: opt('string') },
  measures: { id: s('string'), level: s('number'), occurrence: s('number'), reachedAt: s('date'), status: s('string'), decision: s('string'), createdAt: s('string'), updatedAt: s('string'), triggerCardId: opt('string'), startedAt: opt('date'), completedAt: opt('date'), note: opt('string'), stale: opt('boolean') },
  jokers: { id: s('string'), type: s('string'), termId: s('string'), subjectId: s('string'), title: s('string'), originalDate: s('date'), usedAt: s('date'), createdAt: s('string'), updatedAt: s('string'), makeupDate: opt('date'), makeupTime: opt('string'), note: opt('string'), examId: opt('string'), revokedAt: opt('string'), revokeNote: opt('string') },
  homework: { id: s('string'), subjectId: s('string'), title: s('string'), dueDate: s('date'), priority: s('string'), status: s('string'), createdAt: s('string'), updatedAt: s('string'), description: opt('string'), estimatedMinutes: opt('number'), completedAt: opt('string'), note: opt('string') },
  exams: { id: s('string'), subjectId: s('string'), type: s('string'), date: s('date'), title: s('string'), checklist: s('array'), createdAt: s('string'), updatedAt: s('string'), time: opt('string'), topic: opt('string'), material: opt('string'), manualProgress: opt('number'), targetGrade: opt('number'), resultRaw: opt('string'), resultValue: opt('number'), makeupDate: opt('date'), makeupTime: opt('string'), note: opt('string') },
  events: { id: s('string'), title: s('string'), date: s('date'), allDay: s('boolean'), category: s('string'), createdAt: s('string'), updatedAt: s('string'), endDate: opt('date'), time: opt('string'), endTime: opt('string'), note: opt('string'), reminderMinutes: opt('number') },
  holidays: { id: s('string'), type: s('string'), name: s('string'), start: s('date'), end: s('date'), schoolYear: s('string'), source: s('string'), note: opt('string') },
  rules: { id: s('string'), text: s('string'), official: s('boolean'), order: s('number'), createdAt: s('string') },
  goals: { id: s('string'), title: s('string'), kind: s('string'), archived: s('boolean'), createdAt: s('string'), updatedAt: s('string'), target: opt('number'), subjectId: opt('string'), examId: opt('string'), scope: opt('string'), baseline: opt('number'), customProgress: opt('number'), customDone: opt('boolean'), deadline: opt('date'), achievedAt: opt('string') },
  achievements: { id: s('string'), earnedAt: s('string'), detail: opt('string') },
  periods: { id: s('string'), label: s('string'), order: s('number'), start: opt('string'), end: opt('string'), units: opt('number'), note: opt('string') },
  lessons: { id: s('string'), weekday: s('number'), periodId: s('string'), title: s('string'), teacher: s('string'), room: s('string'), subjectId: opt('string'), group: opt('object'), note: opt('string') },
  lessonChanges: { id: s('string'), date: s('date'), periodId: s('string'), type: s('string'), createdAt: s('string'), lessonId: opt('string'), subjectId: opt('string'), title: opt('string'), teacher: opt('string'), room: opt('string'), note: opt('string') },
  reminderLog: { id: s('string'), firedAt: s('string') },
};

const ENUMS: Partial<Record<CollectionName, Record<string, readonly (string | number)[]>>> = {
  grades: { type: ASSESSMENT_TYPES.map((t) => t.id) },
  cards: { category: CARD_CATEGORIES.map((c) => c.id) },
  cardRemovals: { count: [0, 1, 2], holidayType: HOLIDAY_TYPES.map((h) => h.id) },
  measures: { level: MEASURE_LEVELS, status: ['offen', 'begonnen', 'abgeschlossen'], decision: ['auto', 'pending', 'confirmed', 'dismissed'] },
  jokers: { type: ['klassenarbeit', 'test'] },
  homework: { priority: ['niedrig', 'mittel', 'hoch'], status: ['offen', 'in_bearbeitung', 'erledigt'] },
  exams: { type: ['klassenarbeit', 'test'] },
  events: { category: ['termin', 'erinnerung', 'veranstaltung', 'unterrichtsfrei'] },
  holidays: { type: HOLIDAY_TYPES.map((h) => h.id), source: ['official', 'manual'] },
  lessonChanges: { type: ['ausfall', 'vertretung', 'raum', 'zusatz'] },
};

function checkField(value: unknown, spec: FieldSpec): boolean {
  if (value === undefined) return !!spec.optional;
  if (value === null) return !!spec.nullable;
  switch (spec.type) {
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'date':
      return isValidISODate(value);
    case 'array':
      return Array.isArray(value);
    case 'object':
      return typeof value === 'object' && !Array.isArray(value);
  }
}

export interface ImportResult {
  ok: boolean;
  data?: AppData;
  errors: string[];
  warnings: string[];
  summary: Partial<Record<CollectionName, number>>;
  mode?: 'real' | 'demo';
  exportedAt?: string;
}

const MAX_ERRORS = 25;

function mergeSettings(raw: unknown, today: string): { settings: Settings; errors: string[] } {
  const base = defaultSettings(today);
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') return { settings: base, errors: ['Einstellungen fehlen oder sind ungültig.'] };
  const r = raw as Partial<Settings>;
  const terms = Array.isArray(r.terms) ? r.terms : base.terms;
  for (const t of terms) {
    if (!t || typeof t !== 'object' || typeof t.id !== 'string' || !isValidISODate(t.start) || !isValidISODate(t.end) || (t.half !== 1 && t.half !== 2)) {
      errors.push('Ein Schulhalbjahr in den Einstellungen ist ungültig.');
      break;
    }
  }
  const settings: Settings = {
    ...base,
    ...r,
    id: 'settings',
    profile: { ...base.profile, ...(r.profile ?? {}), avatar: { ...base.profile.avatar, ...(r.profile?.avatar ?? {}) } },
    terms,
    groups: { ...base.groups, ...(r.groups ?? {}) },
    grading: {
      ...base.grading,
      ...(r.grading ?? {}),
      typeWeights: { ...base.grading.typeWeights, ...(r.grading?.typeWeights ?? {}) },
      plusMinus: { ...base.grading.plusMinus, ...(r.grading?.plusMinus ?? {}) },
    },
    appearance: { ...base.appearance, ...(r.appearance ?? {}) },
    reminders: { ...base.reminders, ...(r.reminders ?? {}) },
    schemaVersion: SCHEMA_VERSION,
  };
  return { settings, errors };
}

/**
 * Prüft eine Importdatei vollständig, bevor irgendetwas verändert wird.
 * Liefert normalisierte Daten oder eine Liste verständlicher Fehler.
 */
export function validateImport(text: string, today: string): ImportResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['Die Datei ist kein gültiges JSON.'], warnings, summary: {} };
  }
  if (!json || typeof json !== 'object') return { ok: false, errors: ['Unerwartetes Dateiformat.'], warnings, summary: {} };
  const file = json as Partial<ExportFile>;
  if (file.app !== EXPORT_APP_ID) return { ok: false, errors: ['Diese Datei ist keine School-Hub-Sicherung.'], warnings, summary: {} };
  if (typeof file.version !== 'number' || file.version > SCHEMA_VERSION) {
    return { ok: false, errors: ['Die Sicherung stammt aus einer neueren, nicht unterstützten Version.'], warnings, summary: {} };
  }
  if (!file.data || typeof file.data !== 'object') return { ok: false, errors: ['Die Sicherung enthält keine Daten.'], warnings, summary: {} };

  const raw = file.data as unknown as Record<string, unknown>;
  const out: Partial<AppData> = {};
  const summary: Partial<Record<CollectionName, number>> = {};

  for (const name of COLLECTIONS) {
    const list = raw[name];
    if (list === undefined) {
      (out as Record<string, unknown>)[name] = [];
      summary[name] = 0;
      warnings.push(`„${name}“ fehlt in der Datei und wird leer übernommen.`);
      continue;
    }
    if (!Array.isArray(list)) {
      errors.push(`„${name}“ muss eine Liste sein.`);
      continue;
    }
    const schema = SCHEMAS[name];
    const enums = ENUMS[name] ?? {};
    const ids = new Set<string>();
    list.forEach((item, idx) => {
      if (errors.length >= MAX_ERRORS) return;
      if (!item || typeof item !== 'object') {
        errors.push(`${name}[${idx}]: Eintrag ist kein Objekt.`);
        return;
      }
      const rec = item as Record<string, unknown>;
      for (const [field, spec] of Object.entries(schema)) {
        if (!checkField(rec[field], spec)) errors.push(`${name}[${idx}]: Feld „${field}“ fehlt oder hat einen ungültigen Wert.`);
      }
      for (const [field, allowed] of Object.entries(enums)) {
        if (rec[field] != null && !allowed.includes(rec[field] as string | number)) errors.push(`${name}[${idx}]: Unbekannter Wert „${String(rec[field])}“ für „${field}“.`);
      }
      if (typeof rec.id === 'string') {
        if (ids.has(rec.id)) errors.push(`${name}: doppelte ID „${rec.id}“.`);
        ids.add(rec.id);
      }
    });
    (out as Record<string, unknown>)[name] = list;
    summary[name] = list.length;
  }

  // Inhaltliche Prüfungen
  const data = out as AppData;
  if (!errors.length) {
    for (const g of data.grades) {
      if (g.value < 1 || g.value > 6) errors.push(`Note „${g.title || g.id}“: Notenwert ${g.value} liegt außerhalb von 1–6.`);
      if (g.weight != null && g.weight < 0) errors.push(`Note „${g.title || g.id}“: negative Gewichtung.`);
    }
    for (const h of data.holidays) if (h.end < h.start) errors.push(`Ferien „${h.name}“: Ende liegt vor dem Beginn.`);
    const subjectIds = new Set(data.subjects.map((x) => x.id));
    const orphan = data.grades.filter((g) => !subjectIds.has(g.subjectId)).length;
    if (orphan) errors.push(`${orphan} Note(n) verweisen auf ein unbekanntes Fach.`);
    const removalHolidays = new Set<string>();
    for (const r of data.cardRemovals.filter((x) => !x.undoneAt)) {
      if (removalHolidays.has(r.holidayId)) errors.push('Dieselben Ferien wurden mehrfach für eine Kartenentfernung berücksichtigt.');
      removalHolidays.add(r.holidayId);
    }
    const jokerKeys = new Set<string>();
    for (const j of data.jokers.filter((x) => !x.revokedAt)) {
      const key = `${j.termId}|${j.type}`;
      if (jokerKeys.has(key)) errors.push('Ein Joker wurde im selben Halbjahr mehrfach verwendet.');
      jokerKeys.add(key);
    }
  }

  const { settings, errors: settingsErrors } = mergeSettings(raw.settings, today);
  errors.push(...settingsErrors);
  if (!errors.length) {
    const termIds = new Set(settings.terms.map((t) => t.id));
    const unknownTerms = data.grades.filter((g) => !termIds.has(g.termId)).length;
    if (unknownTerms) warnings.push(`${unknownTerms} Note(n) gehören zu einem Halbjahr, das in den Einstellungen fehlt.`);
  }

  if (errors.length) return { ok: false, errors: errors.slice(0, MAX_ERRORS), warnings, summary };
  return { ok: true, data: { ...data, settings }, errors: [], warnings, summary, mode: file.mode === 'demo' ? 'demo' : 'real', exportedAt: file.exportedAt };
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

function csvCell(value: unknown): string {
  const str = value == null ? '' : String(value);
  return /[";\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export function toCsv(rows: unknown[][]): string {
  // BOM, damit Excel UTF-8 (Umlaute) korrekt erkennt; Semikolon für deutsche Tabellenprogramme
  return '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
}

export function gradesCsv(data: AppData): string {
  const subjects = new Map(data.subjects.map((x) => [x.id, x.name]));
  const terms = new Map(data.settings.terms.map((t) => [t.id, t]));
  const rows: unknown[][] = [['Datum', 'Fach', 'Note', 'Notenwert', 'Leistungsart', 'Titel', 'Thema', 'Gewichtung', 'Punkte', 'Max. Punkte', 'Halbjahr', 'Bemerkung']];
  for (const g of [...data.grades].sort((a, b) => a.date.localeCompare(b.date))) {
    rows.push([
      g.date,
      subjects.get(g.subjectId) ?? g.subjectId,
      g.raw,
      formatNumber(g.value, 2),
      ASSESSMENT_LABEL[g.type],
      g.title,
      g.topic ?? '',
      g.weight != null ? formatNumber(g.weight, 2) : 'Standard',
      g.points ?? '',
      g.maxPoints ?? '',
      termLabel(terms.get(g.termId) ?? null),
      g.note ?? '',
    ]);
  }
  return toCsv(rows);
}

export function cardsCsv(data: AppData, removedBy: Map<string, string>): string {
  const subjects = new Map(data.subjects.map((x) => [x.id, x.name]));
  const terms = new Map(data.settings.terms.map((t) => [t.id, t]));
  const removals = new Map(data.cardRemovals.map((r) => [r.id, r]));
  const rows: unknown[][] = [['Datum', 'Uhrzeit', 'Grund', 'Kategorie', 'Fach', 'Lehrkraft', 'Beschreibung', 'Notiz', 'Halbjahr', 'Status']];
  for (const c of [...data.cards].sort((a, b) => a.date.localeCompare(b.date))) {
    const rem = removedBy.get(c.id);
    rows.push([
      c.date,
      c.time ?? '',
      c.reason,
      CARD_CATEGORY_LABEL[c.category],
      c.subjectId ? subjects.get(c.subjectId) ?? '' : '',
      c.teacher ?? '',
      c.description ?? '',
      c.note ?? '',
      termLabel(terms.get(c.termId) ?? null),
      rem ? `Entfernt (${removals.get(rem)?.holidayName ?? 'Ferien'})` : 'Aktiv',
    ]);
  }
  for (const r of data.cardRemovals) {
    rows.push([r.date, '', `Ferien-Entscheidung: ${r.count} Karte(n) entfernt`, '', '', '', r.holidayName, r.note ?? '', '', r.undoneAt ? 'Rückgängig gemacht' : 'Dokumentiert']);
  }
  return toCsv(rows);
}
