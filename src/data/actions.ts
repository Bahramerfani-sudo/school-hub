import { validateRemoval } from '../domain/cards';
import { validateHoliday } from '../domain/calendar';
import { nowIso, todayISO, isValidISODate, isValidHHMM } from '../domain/dates';
import { nearestTerm, validatePoints, validateWeight } from '../domain/grades';
import { goalCurrentAverage, type GoalContext } from '../domain/goals';
import { validateJokerUsage } from '../domain/jokers';
import { gradeForExam, validateExam, validateHomework } from '../domain/planner';
import type {
  CalendarEvent,
  CardRemoval,
  Exam,
  Goal,
  Grade,
  Holiday,
  Homework,
  HomeworkStatus,
  ID,
  ISODate,
  JokerUsage,
  Lesson,
  LessonChange,
  MeasureRecord,
  MeasureStatus,
  Period,
  Rule,
  Settings,
  Subject,
  YellowCard,
} from '../domain/types';
import { uid } from '../lib/id';
import { del, put, useStore, type Mutation } from './store';
import { getDerived } from './derived';

export type Result = { ok: true; id?: string } | { ok: false; errors: string[] };

const state = () => useStore.getState();
const data = () => state().data;
const commit = (m: Mutation[], label: string, toastText?: string | false, offerUndo = true) =>
  state().commit(m, { label, toast: toastText ?? label, offerUndo });

const fail = (errors: string[]): Result => ({ ok: false, errors });

function goalCurrentAverageSafe(draft: Pick<Goal, 'kind' | 'scope' | 'subjectId'>, ctx: GoalContext): number | null {
  if (draft.kind !== 'overall_average' && draft.kind !== 'subject_average') return null;
  return goalCurrentAverage({ ...draft, id: '', title: '', archived: false, createdAt: '', updatedAt: '' } as Goal, ctx);
}

// ---------------------------------------------------------------------------
// Einstellungen
// ---------------------------------------------------------------------------

export function updateSettings(fn: (s: Settings) => Settings, label = 'Einstellungen gespeichert', toastText: string | false = false) {
  const next = fn(structuredClone(data().settings));
  state().commit([{ type: 'settings', value: next }], { label, toast: toastText, offerUndo: false });
}

/** Fremdsprache wählen: aktualisiert Stundenplan-Gruppe und „belegt“-Status der Sprachfächer. */
export function setLanguage(option: string | null) {
  const d = data();
  const chosen = option ? d.lessons.find((l) => l.group?.category === 'language' && l.group.option === option)?.subjectId ?? null : null;
  const muts: Mutation[] = [];
  for (const s of d.subjects.filter((x) => x.kind === 'language')) {
    const enrolled = s.id === chosen;
    if (s.enrolled !== enrolled) muts.push(put('subjects', { ...s, enrolled }));
  }
  const settings = structuredClone(d.settings);
  settings.groups.language = option;
  muts.push({ type: 'settings', value: settings });
  state().commit(muts, { label: 'Fremdsprache geändert', toast: 'Fremdsprache gespeichert', offerUndo: true });
}

export function setElective(option: string | null, name?: string) {
  updateSettings((s) => ({ ...s, groups: { ...s.groups, elective: option, electiveName: name ?? s.groups.electiveName } }), 'Wahlpflichtkurs geändert', 'Wahlpflichtkurs gespeichert');
}

export function setSupport(options: string[] | null) {
  updateSettings((s) => ({ ...s, groups: { ...s.groups, support: options } }), 'Förderunterricht geändert', 'Förderunterricht gespeichert');
}

// ---------------------------------------------------------------------------
// Fächer
// ---------------------------------------------------------------------------

export function saveSubject(input: Partial<Subject> & { name: string }): Result {
  const errors: string[] = [];
  if (!input.name.trim()) errors.push('Bitte einen Namen angeben.');
  if (input.weight != null && (!(input.weight >= 0) || input.weight > 20)) errors.push('Das Fachgewicht muss zwischen 0 und 20 liegen.');
  if (input.target != null && (input.target < 1 || input.target > 6)) errors.push('Das Notenziel muss zwischen 1 und 6 liegen.');
  const dup = data().subjects.find((s) => s.name.trim().toLowerCase() === input.name.trim().toLowerCase() && s.id !== input.id);
  if (dup) errors.push('Ein Fach mit diesem Namen existiert bereits.');
  if (errors.length) return fail(errors);
  const existing = input.id ? data().subjects.find((s) => s.id === input.id) : undefined;
  const subject: Subject = {
    id: existing?.id ?? uid('s'),
    name: input.name.trim(),
    short: (input.short ?? input.name.slice(0, 3)).trim() || input.name.slice(0, 3),
    color: input.color ?? existing?.color ?? '#5b5bd6',
    icon: input.icon ?? existing?.icon ?? 'book',
    kind: input.kind ?? existing?.kind ?? 'regular',
    graded: input.graded ?? existing?.graded ?? true,
    enrolled: input.enrolled ?? existing?.enrolled ?? true,
    archived: input.archived ?? existing?.archived ?? false,
    weight: input.weight ?? existing?.weight ?? 1,
    target: input.target === undefined ? existing?.target ?? null : input.target,
    typeWeights: input.typeWeights ?? existing?.typeWeights,
    order: existing?.order ?? Math.max(0, ...data().subjects.map((s) => s.order)) + 1,
    builtIn: existing?.builtIn,
  };
  commit([put('subjects', subject)], existing ? 'Fach aktualisiert' : 'Fach hinzugefügt');
  return { ok: true, id: subject.id };
}

export function setSubjectArchived(id: ID, archived: boolean) {
  const s = data().subjects.find((x) => x.id === id);
  if (s) commit([put('subjects', { ...s, archived })], archived ? 'Fach archiviert' : 'Fach wiederhergestellt');
}

export function subjectUsage(id: ID) {
  const d = data();
  return {
    grades: d.grades.filter((g) => g.subjectId === id).length,
    homework: d.homework.filter((h) => h.subjectId === id).length,
    exams: d.exams.filter((e) => e.subjectId === id).length,
    lessons: d.lessons.filter((l) => l.subjectId === id).length,
    jokers: d.jokers.filter((j) => j.subjectId === id).length,
  };
}

/** Löscht ein Fach inklusive zugehöriger Noten, Hausaufgaben und Prüfungen (rückgängig machbar). */
export function deleteSubject(id: ID) {
  const d = data();
  const muts: Mutation[] = [del('subjects', id)];
  for (const g of d.grades.filter((x) => x.subjectId === id)) muts.push(del('grades', g.id));
  for (const h of d.homework.filter((x) => x.subjectId === id)) muts.push(del('homework', h.id));
  for (const e of d.exams.filter((x) => x.subjectId === id)) muts.push(del('exams', e.id));
  for (const l of d.lessons.filter((x) => x.subjectId === id)) muts.push(put('lessons', { ...l, subjectId: null }));
  commit(muts, 'Fach gelöscht');
}

export function moveSubject(id: ID, dir: -1 | 1) {
  const list = [...data().subjects].sort((a, b) => a.order - b.order);
  const i = list.findIndex((s) => s.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  const a = list[i];
  const b = list[j];
  state().commit([put('subjects', { ...a, order: b.order }), put('subjects', { ...b, order: a.order })], { label: 'Reihenfolge geändert', toast: false });
}

// ---------------------------------------------------------------------------
// Noten
// ---------------------------------------------------------------------------

export type GradeDraft = Omit<Grade, 'id' | 'createdAt' | 'updatedAt' | 'termId'> & { id?: ID; termId?: ID | null };

export function validateGradeDraft(g: GradeDraft): string[] {
  const errors: string[] = [];
  if (!g.subjectId || !data().subjects.some((s) => s.id === g.subjectId)) errors.push('Bitte ein Fach wählen.');
  if (!(g.value >= 1 && g.value <= 6)) errors.push('Die Note muss zwischen 1 und 6 liegen.');
  if (!isValidISODate(g.date)) errors.push('Bitte ein gültiges Datum angeben.');
  const w = validateWeight(g.weight);
  if (w) errors.push(w);
  const p = validatePoints(g.points, g.maxPoints);
  if (p) errors.push(p);
  if (g.examId) {
    const other = data().grades.find((x) => x.examId === g.examId && x.id !== g.id);
    if (other) errors.push('Für diese Prüfung ist bereits eine Note eingetragen.');
  }
  return errors;
}

export function saveGrade(draft: GradeDraft, opts: { toast?: string | false } = {}): Result {
  const errors = validateGradeDraft(draft);
  if (errors.length) return fail(errors);
  const d = data();
  const existing = draft.id ? d.grades.find((g) => g.id === draft.id) : undefined;
  const ts = nowIso();
  const termId = draft.termId || nearestTerm(d.settings.terms, draft.date)?.id || 'ohne';
  const grade: Grade = {
    ...draft,
    id: existing?.id ?? uid('g'),
    title: draft.title.trim(),
    termId,
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  };
  commit([put('grades', grade)], existing ? 'Note aktualisiert' : 'Note eingetragen', opts.toast);
  return { ok: true, id: grade.id };
}

export function deleteGrade(id: ID) {
  commit([del('grades', id)], 'Note gelöscht');
}

// ---------------------------------------------------------------------------
// Gelbe Karten
// ---------------------------------------------------------------------------

export type CardDraft = Omit<YellowCard, 'id' | 'createdAt' | 'updatedAt' | 'termId'> & { id?: ID; termId?: ID | null };

export function saveCard(draft: CardDraft): Result {
  const errors: string[] = [];
  if (!isValidISODate(draft.date)) errors.push('Bitte ein gültiges Datum angeben.');
  if (draft.time && !isValidHHMM(draft.time)) errors.push('Bitte eine gültige Uhrzeit angeben (HH:MM).');
  if (!draft.reason.trim()) errors.push('Bitte den Grund des Regelverstoßes angeben.');
  if (draft.date > todayISO()) errors.push('Das Datum darf nicht in der Zukunft liegen.');
  if (errors.length) return fail(errors);
  const d = data();
  const existing = draft.id ? d.cards.find((c) => c.id === draft.id) : undefined;
  const ts = nowIso();
  const card: YellowCard = {
    ...draft,
    id: existing?.id ?? uid('c'),
    reason: draft.reason.trim(),
    termId: draft.termId || nearestTerm(d.settings.terms, draft.date)?.id || 'ohne',
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  };
  commit([put('cards', card)], existing ? 'Gelbe Karte aktualisiert' : 'Gelbe Karte eingetragen');
  return { ok: true, id: card.id };
}

export function deleteCard(id: ID) {
  commit([del('cards', id)], 'Gelbe Karte gelöscht');
}

export function recordRemoval(holidayId: ID, count: 0 | 1 | 2, date: ISODate, note = ''): Result {
  const d = data();
  const holiday = d.holidays.find((h) => h.id === holidayId);
  if (!holiday) return fail(['Die Ferien wurden nicht gefunden.']);
  const err = validateRemoval({ holiday, count, date }, d.cardRemovals, todayISO());
  if (err) return fail([err]);
  const removal: CardRemoval = {
    id: uid('r'),
    holidayId,
    holidayType: holiday.type,
    holidayName: holiday.name,
    count,
    date,
    note,
    createdAt: nowIso(),
    undoneAt: null,
  };
  const text = count === 0 ? `${holiday.name}: keine Karte entfernt` : `${holiday.name}: ${count === 1 ? 'eine Karte' : 'zwei Karten'} entfernt`;
  commit([put('cardRemovals', removal)], text);
  return { ok: true, id: removal.id };
}

/** Macht eine Ferien-Entscheidung rückgängig – der Eintrag bleibt als „rückgängig gemacht“ dokumentiert. */
export function undoRemoval(id: ID) {
  const r = data().cardRemovals.find((x) => x.id === id);
  if (r && !r.undoneAt) commit([put('cardRemovals', { ...r, undoneAt: nowIso() })], 'Ferien-Entscheidung rückgängig gemacht');
}

export function setMeasureStatus(id: ID, status: MeasureStatus) {
  const m = data().measures.find((x) => x.id === id);
  if (!m) return;
  const today = todayISO();
  const next: MeasureRecord = {
    ...m,
    status,
    startedAt: status === 'offen' ? null : m.startedAt ?? today,
    completedAt: status === 'abgeschlossen' ? m.completedAt ?? today : null,
    updatedAt: nowIso(),
  };
  commit([put('measures', next)], status === 'abgeschlossen' ? 'Maßnahme abgeschlossen' : status === 'begonnen' ? 'Maßnahme begonnen' : 'Maßnahme wieder offen');
}

export function saveMeasureDetails(id: ID, patch: Partial<Pick<MeasureRecord, 'note' | 'startedAt' | 'completedAt'>>) {
  const m = data().measures.find((x) => x.id === id);
  if (m) commit([put('measures', { ...m, ...patch, updatedAt: nowIso() })], 'Maßnahme aktualisiert');
}

export function decideMeasure(id: ID, decision: 'confirmed' | 'dismissed') {
  const m = data().measures.find((x) => x.id === id);
  if (m) commit([put('measures', { ...m, decision, updatedAt: nowIso() })], decision === 'confirmed' ? 'Maßnahme bestätigt' : 'Als „keine erneute Maßnahme“ markiert');
}

export function deleteMeasure(id: ID) {
  commit([del('measures', id)], 'Maßnahmen-Eintrag gelöscht');
}

// ---------------------------------------------------------------------------
// Joker
// ---------------------------------------------------------------------------

export type JokerDraft = Omit<JokerUsage, 'id' | 'createdAt' | 'updatedAt' | 'revokedAt' | 'revokeNote'> & { id?: ID };

export function saveJoker(draft: JokerDraft): Result {
  const d = data();
  const errors = validateJokerUsage(draft, d.jokers, d.exams, d.settings.terms);
  if (errors.length) return fail(errors);
  const existing = draft.id ? d.jokers.find((j) => j.id === draft.id) : undefined;
  const ts = nowIso();
  const usage: JokerUsage = { ...draft, id: existing?.id ?? uid('j'), revokedAt: existing?.revokedAt ?? null, revokeNote: existing?.revokeNote, createdAt: existing?.createdAt ?? ts, updatedAt: ts };
  const muts: Mutation[] = [put('jokers', usage)];
  if (draft.examId) {
    const exam = d.exams.find((e) => e.id === draft.examId);
    if (exam && (exam.makeupDate !== (draft.makeupDate ?? null) || exam.makeupTime !== (draft.makeupTime ?? null))) {
      muts.push(put('exams', { ...exam, makeupDate: draft.makeupDate ?? null, makeupTime: draft.makeupTime ?? null, updatedAt: ts }));
    }
  }
  commit(muts, existing ? 'Joker aktualisiert' : 'Joker eingesetzt');
  return { ok: true, id: usage.id };
}

/** Korrektur: Joker wurde versehentlich als benutzt markiert – er wird wieder verfügbar, die Korrektur bleibt in der Historie. */
export function revokeJoker(id: ID, note = '') {
  const j = data().jokers.find((x) => x.id === id);
  if (j && !j.revokedAt) commit([put('jokers', { ...j, revokedAt: nowIso(), revokeNote: note, updatedAt: nowIso() })], 'Joker-Nutzung zurückgenommen');
}

export function deleteJoker(id: ID) {
  commit([del('jokers', id)], 'Joker-Eintrag gelöscht');
}

// ---------------------------------------------------------------------------
// Hausaufgaben
// ---------------------------------------------------------------------------

export type HomeworkDraft = Omit<Homework, 'id' | 'createdAt' | 'updatedAt' | 'completedAt'> & { id?: ID };

export function saveHomework(draft: HomeworkDraft): Result {
  const errors = validateHomework(draft);
  if (errors.length) return fail(errors);
  const existing = draft.id ? data().homework.find((h) => h.id === draft.id) : undefined;
  const ts = nowIso();
  const hw: Homework = {
    ...draft,
    id: existing?.id ?? uid('h'),
    title: draft.title.trim(),
    completedAt: draft.status === 'erledigt' ? existing?.completedAt ?? ts : null,
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  };
  commit([put('homework', hw)], existing ? 'Hausaufgabe aktualisiert' : 'Hausaufgabe eingetragen');
  return { ok: true, id: hw.id };
}

export function setHomeworkStatus(id: ID, status: HomeworkStatus) {
  const h = data().homework.find((x) => x.id === id);
  if (!h) return;
  const ts = nowIso();
  commit([put('homework', { ...h, status, completedAt: status === 'erledigt' ? ts : null, updatedAt: ts })], status === 'erledigt' ? 'Hausaufgabe erledigt' : 'Hausaufgabe wieder offen');
}

export function deleteHomework(id: ID) {
  commit([del('homework', id)], 'Hausaufgabe gelöscht');
}

// ---------------------------------------------------------------------------
// Prüfungen
// ---------------------------------------------------------------------------

export type ExamDraft = Omit<Exam, 'id' | 'createdAt' | 'updatedAt'> & { id?: ID };

export function saveExam(draft: ExamDraft): Result {
  const errors = validateExam(draft);
  const d = data();
  const existing = draft.id ? d.exams.find((e) => e.id === draft.id) : undefined;
  const linkedJoker = existing ? d.jokers.find((j) => j.examId === existing.id && !j.revokedAt) : undefined;
  if (linkedJoker && linkedJoker.type !== draft.type) errors.push('Die Prüfungsart passt nicht mehr zum eingesetzten Joker. Nimm zuerst die Joker-Nutzung zurück.');
  if (errors.length) return fail(errors);
  const ts = nowIso();
  const exam: Exam = { ...draft, id: existing?.id ?? uid('e'), title: draft.title.trim(), createdAt: existing?.createdAt ?? ts, updatedAt: ts };
  const muts: Mutation[] = [put('exams', exam)];
  if (linkedJoker && (linkedJoker.makeupDate ?? null) !== (exam.makeupDate ?? null)) {
    muts.push(put('jokers', { ...linkedJoker, makeupDate: exam.makeupDate ?? null, makeupTime: exam.makeupTime ?? null, updatedAt: ts }));
  }
  commit(muts, existing ? 'Prüfung aktualisiert' : 'Prüfung eingetragen');
  return { ok: true, id: exam.id };
}

export function deleteExam(id: ID) {
  const d = data();
  const muts: Mutation[] = [del('exams', id)];
  for (const g of d.grades.filter((x) => x.examId === id)) muts.push(put('grades', { ...g, examId: null }));
  for (const j of d.jokers.filter((x) => x.examId === id)) muts.push(put('jokers', { ...j, examId: null }));
  commit(muts, 'Prüfung gelöscht');
}

export function updateChecklist(examId: ID, checklist: Exam['checklist']) {
  const e = data().exams.find((x) => x.id === examId);
  if (e) state().commit([put('exams', { ...e, checklist, updatedAt: nowIso() })], { label: 'Checkliste geändert', toast: false });
}

export function setExamProgress(examId: ID, manualProgress: number) {
  const e = data().exams.find((x) => x.id === examId);
  if (e) state().commit([put('exams', { ...e, manualProgress, updatedAt: nowIso() })], { label: 'Lernfortschritt geändert', toast: false });
}

/** Erhaltene Note in das Notensystem übernehmen – ohne doppelte Einträge (bestehende Note wird aktualisiert). */
export function transferExamGrade(examId: ID, value: number, raw: string, extra: { points?: number | null; maxPoints?: number | null } = {}): Result {
  const d = data();
  const exam = d.exams.find((e) => e.id === examId);
  if (!exam) return fail(['Prüfung nicht gefunden.']);
  const existing = gradeForExam(examId, d.grades);
  const ts = nowIso();
  const date = (() => {
    const joker = d.jokers.find((j) => j.examId === examId && !j.revokedAt);
    return exam.makeupDate ?? joker?.makeupDate ?? exam.date;
  })();
  const draft: GradeDraft = {
    id: existing?.id,
    subjectId: exam.subjectId,
    value,
    raw,
    date: existing?.date ?? date,
    title: existing?.title ?? exam.title,
    topic: existing?.topic ?? exam.topic ?? '',
    type: exam.type,
    weight: existing?.weight ?? null,
    points: extra.points ?? existing?.points ?? null,
    maxPoints: extra.maxPoints ?? existing?.maxPoints ?? null,
    note: existing?.note ?? '',
    examId,
    termId: existing?.termId ?? null,
  };
  const errors = validateGradeDraft(draft);
  if (errors.length) return fail(errors);
  const grade: Grade = {
    ...draft,
    id: existing?.id ?? uid('g'),
    termId: existing?.termId ?? nearestTerm(d.settings.terms, draft.date)?.id ?? 'ohne',
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  };
  commit(
    [put('grades', grade), put('exams', { ...exam, resultRaw: raw, resultValue: value, updatedAt: ts })],
    existing ? 'Note der Prüfung aktualisiert' : 'Note übernommen',
  );
  return { ok: true, id: grade.id };
}

// ---------------------------------------------------------------------------
// Kalender, Ferien, Regeln, Ziele
// ---------------------------------------------------------------------------

export type EventDraft = Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'> & { id?: ID };

export function saveEvent(draft: EventDraft): Result {
  const errors: string[] = [];
  if (!draft.title.trim()) errors.push('Bitte einen Titel angeben.');
  if (!isValidISODate(draft.date)) errors.push('Bitte ein gültiges Datum angeben.');
  if (draft.endDate && (!isValidISODate(draft.endDate) || draft.endDate < draft.date)) errors.push('Das Enddatum muss nach dem Beginn liegen.');
  if (!draft.allDay && draft.time && !isValidHHMM(draft.time)) errors.push('Ungültige Uhrzeit.');
  if (!draft.allDay && draft.time && draft.endTime && draft.endTime <= draft.time && (!draft.endDate || draft.endDate === draft.date)) errors.push('Die Endzeit muss nach der Startzeit liegen.');
  if (errors.length) return fail(errors);
  const existing = draft.id ? data().events.find((e) => e.id === draft.id) : undefined;
  const ts = nowIso();
  const ev: CalendarEvent = { ...draft, id: existing?.id ?? uid('ev'), title: draft.title.trim(), createdAt: existing?.createdAt ?? ts, updatedAt: ts };
  commit([put('events', ev)], existing ? 'Termin aktualisiert' : 'Termin eingetragen');
  return { ok: true, id: ev.id };
}

export function deleteEvent(id: ID) {
  commit([del('events', id)], 'Termin gelöscht');
}

export function saveHoliday(draft: Omit<Holiday, 'id' | 'source'> & { id?: ID; source?: Holiday['source'] }): Result {
  const d = data();
  const err = validateHoliday(draft, d.holidays, draft.id);
  if (err) return fail([err]);
  const existing = draft.id ? d.holidays.find((h) => h.id === draft.id) : undefined;
  const h: Holiday = { ...draft, id: existing?.id ?? uid('hol'), source: existing && existing.start === draft.start && existing.end === draft.end ? existing.source : 'manual' };
  commit([put('holidays', h)], existing ? 'Ferien aktualisiert' : 'Ferien hinzugefügt');
  return { ok: true, id: h.id };
}

export function deleteHoliday(id: ID): Result {
  const used = data().cardRemovals.some((r) => r.holidayId === id && !r.undoneAt);
  if (used) return fail(['Für diese Ferien ist eine Kartenentfernung dokumentiert. Mache sie zuerst rückgängig.']);
  commit([del('holidays', id)], 'Ferien gelöscht');
  return { ok: true };
}

export function saveRule(text: string, id?: ID): Result {
  if (!text.trim()) return fail(['Bitte einen Regeltext eingeben.']);
  const existing = id ? data().rules.find((r) => r.id === id) : undefined;
  if (existing?.official) return fail(['Offizielle Schulregeln können nicht verändert werden.']);
  const rule: Rule = existing
    ? { ...existing, text: text.trim() }
    : { id: uid('rule'), text: text.trim(), official: false, order: Math.max(0, ...data().rules.map((r) => r.order)) + 1, createdAt: nowIso() };
  commit([put('rules', rule)], existing ? 'Regel aktualisiert' : 'Eigene Regel hinzugefügt');
  return { ok: true, id: rule.id };
}

export function deleteRule(id: ID): Result {
  const r = data().rules.find((x) => x.id === id);
  if (r?.official) return fail(['Offizielle Schulregeln können nicht gelöscht werden.']);
  commit([del('rules', id)], 'Regel gelöscht');
  return { ok: true };
}

export type GoalDraft = Omit<Goal, 'id' | 'createdAt' | 'updatedAt' | 'archived' | 'achievedAt' | 'baseline'> & { id?: ID };

export function saveGoal(draft: GoalDraft): Result {
  const errors: string[] = [];
  if (!draft.title.trim()) errors.push('Bitte einen Titel angeben.');
  if ((draft.kind === 'overall_average' || draft.kind === 'subject_average') && !(draft.target != null && draft.target >= 1 && draft.target <= 6)) errors.push('Der Zielwert muss zwischen 1 und 6 liegen.');
  if (draft.kind === 'subject_average' && !draft.subjectId) errors.push('Bitte ein Fach wählen.');
  if ((draft.kind === 'no_cards' || draft.kind === 'good_streak') && !(draft.target != null && draft.target >= 1)) errors.push('Bitte eine Anzahl größer 0 angeben.');
  if (errors.length) return fail(errors);
  const d = data();
  const existing = draft.id ? d.goals.find((g) => g.id === draft.id) : undefined;
  const ts = nowIso();
  const changedTarget = existing && (existing.target !== draft.target || existing.subjectId !== draft.subjectId || existing.scope !== draft.scope || existing.kind !== draft.kind);
  const goal: Goal = {
    ...draft,
    id: existing?.id ?? uid('goal'),
    title: draft.title.trim(),
    archived: existing?.archived ?? false,
    achievedAt: changedTarget ? null : existing?.achievedAt ?? null,
    baseline: existing && !changedTarget ? existing.baseline ?? null : goalCurrentAverageSafe(draft, getDerived(d, todayISO()).goalContext),
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  };
  commit([put('goals', goal)], existing ? 'Ziel aktualisiert' : 'Ziel angelegt');
  return { ok: true, id: goal.id };
}

export function setGoalArchived(id: ID, archived: boolean) {
  const g = data().goals.find((x) => x.id === id);
  if (g) commit([put('goals', { ...g, archived, updatedAt: nowIso() })], archived ? 'Ziel archiviert' : 'Ziel reaktiviert');
}

export function updateGoalCustom(id: ID, patch: Pick<Goal, 'customProgress' | 'customDone'>) {
  const g = data().goals.find((x) => x.id === id);
  if (g) state().commit([put('goals', { ...g, ...patch, updatedAt: nowIso() })], { label: 'Zielfortschritt geändert', toast: false });
}

export function deleteGoal(id: ID) {
  commit([del('goals', id)], 'Ziel gelöscht');
}

// ---------------------------------------------------------------------------
// Stundenplan
// ---------------------------------------------------------------------------

export function saveLesson(draft: Omit<Lesson, 'id'> & { id?: ID }): Result {
  const errors: string[] = [];
  if (!draft.title.trim()) errors.push('Bitte eine Bezeichnung angeben.');
  if (!(draft.weekday >= 1 && draft.weekday <= 5)) errors.push('Bitte einen Wochentag wählen.');
  if (!data().periods.some((p) => p.id === draft.periodId)) errors.push('Bitte einen Block wählen.');
  if (draft.group && !draft.group.option.trim()) errors.push('Bitte eine Gruppenbezeichnung angeben.');
  if (errors.length) return fail(errors);
  const existing = draft.id ? data().lessons.find((l) => l.id === draft.id) : undefined;
  const lesson: Lesson = { ...draft, id: existing?.id ?? uid('l'), title: draft.title.trim(), teacher: draft.teacher.trim(), room: draft.room.trim() };
  commit([put('lessons', lesson)], existing ? 'Unterricht aktualisiert' : 'Unterricht hinzugefügt');
  return { ok: true, id: lesson.id };
}

export function deleteLesson(id: ID) {
  const muts: Mutation[] = [del('lessons', id)];
  for (const c of data().lessonChanges.filter((x) => x.lessonId === id)) muts.push(del('lessonChanges', c.id));
  commit(muts, 'Unterricht entfernt');
}

export function savePeriod(draft: Omit<Period, 'id' | 'order'> & { id?: ID; order?: number }): Result {
  const errors: string[] = [];
  if (!draft.label.trim()) errors.push('Bitte eine Bezeichnung angeben.');
  const hasStart = !!draft.start;
  const hasEnd = !!draft.end;
  if (hasStart !== hasEnd) errors.push('Bitte Beginn und Ende angeben – oder beide leer lassen, wenn die Uhrzeit unbekannt ist.');
  if (hasStart && (!isValidHHMM(draft.start) || !isValidHHMM(draft.end))) errors.push('Ungültige Uhrzeit (HH:MM).');
  if (hasStart && hasEnd && (draft.end as string) <= (draft.start as string)) errors.push('Das Ende muss nach dem Beginn liegen.');
  if (errors.length) return fail(errors);
  const d = data();
  const existing = draft.id ? d.periods.find((p) => p.id === draft.id) : undefined;
  const period: Period = {
    ...draft,
    id: existing?.id ?? uid('p'),
    label: draft.label.trim(),
    start: draft.start || null,
    end: draft.end || null,
    order: draft.order ?? existing?.order ?? Math.max(-1, ...d.periods.map((p) => p.order)) + 1,
  };
  commit([put('periods', period)], existing ? 'Unterrichtszeit aktualisiert' : 'Block hinzugefügt');
  return { ok: true, id: period.id };
}

export function deletePeriod(id: ID) {
  const d = data();
  const muts: Mutation[] = [del('periods', id)];
  for (const l of d.lessons.filter((x) => x.periodId === id)) muts.push(del('lessons', l.id));
  for (const c of d.lessonChanges.filter((x) => x.periodId === id)) muts.push(del('lessonChanges', c.id));
  commit(muts, 'Block entfernt');
}

export function saveLessonChange(draft: Omit<LessonChange, 'id' | 'createdAt'> & { id?: ID }): Result {
  const errors: string[] = [];
  if (!isValidISODate(draft.date)) errors.push('Bitte ein Datum angeben.');
  if (draft.type === 'raum' && !draft.room?.trim()) errors.push('Bitte den neuen Raum angeben.');
  if (draft.type === 'vertretung' && !draft.teacher?.trim() && !draft.subjectId && !draft.room?.trim()) errors.push('Bitte Lehrkraft, Fach oder Raum der Vertretung angeben.');
  if (draft.type === 'zusatz' && !draft.title?.trim() && !draft.subjectId) errors.push('Bitte Fach oder Bezeichnung angeben.');
  if (errors.length) return fail(errors);
  const existing = draft.id ? data().lessonChanges.find((c) => c.id === draft.id) : undefined;
  const change: LessonChange = { ...draft, id: existing?.id ?? uid('lc'), createdAt: existing?.createdAt ?? nowIso() };
  commit([put('lessonChanges', change)], existing ? 'Änderung aktualisiert' : 'Änderung eingetragen');
  return { ok: true, id: change.id };
}

export function deleteLessonChange(id: ID) {
  commit([del('lessonChanges', id)], 'Änderung entfernt');
}

export function markReminderFired(key: string) {
  state().commit([put('reminderLog', { id: key, firedAt: nowIso() })], { undoable: false, toast: false });
}
