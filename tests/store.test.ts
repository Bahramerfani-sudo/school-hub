import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../src/data/store';
import { deleteDatabase } from '../src/data/db';
import { recordRemoval, saveCard, saveGrade, saveJoker, saveExam, transferExamGrade, setLanguage, deleteGrade, revokeJoker } from '../src/data/actions';
import { getDerived } from '../src/data/derived';
import { todayISO, addDays } from '../src/domain/dates';
import { buildExport, validateImport } from '../src/domain/importExport';

const s = () => useStore.getState();

async function restart(mode: 'real' | 'demo' = 'real') {
  await s().init(mode);
}

const today = todayISO();
const past = (n: number) => addDays(today, -n);

beforeEach(async () => {
  await deleteDatabase('real');
  await deleteDatabase('demo');
  localStorage.clear();
  await restart('real');
});

describe('Datenhaltung (Integration mit IndexedDB)', () => {
  it('erster Start: Stundenplan & Regeln eingerichtet, Noten/Karten/Joker leer', () => {
    const d = s().data;
    expect(s().storage).toBe('indexeddb');
    expect(d.lessons.length).toBeGreaterThan(30);
    expect(d.rules.filter((r) => r.official)).toHaveLength(3);
    expect(d.grades).toEqual([]);
    expect(d.cards).toEqual([]);
    expect(d.jokers).toEqual([]);
    expect(d.holidays.length).toBeGreaterThan(10);
  });

  it('Speicherung bleibt nach einem Neustart erhalten', async () => {
    const r = saveGrade({ subjectId: 'ma', value: 2, raw: '2', date: past(1), title: 'Test 1', type: 'test', weight: null });
    expect(r.ok).toBe(true);
    await new Promise((res) => setTimeout(res, 50));
    await restart('real');
    expect(s().data.grades).toHaveLength(1);
    expect(s().data.grades[0].title).toBe('Test 1');
  });

  it('Bearbeiten, Löschen und Rückgängig', async () => {
    const r = saveGrade({ subjectId: 'ma', value: 2, raw: '2', date: past(1), title: 'A', type: 'test', weight: null });
    if (!r.ok) throw new Error('save failed');
    saveGrade({ id: r.id, subjectId: 'ma', value: 3, raw: '3', date: past(1), title: 'A', type: 'test', weight: null });
    expect(s().data.grades[0].value).toBe(3);
    deleteGrade(r.id!);
    expect(s().data.grades).toHaveLength(0);
    s().undo();
    expect(s().data.grades[0].value).toBe(3);
    s().undo();
    expect(s().data.grades[0].value).toBe(2);
    await new Promise((res) => setTimeout(res, 50));
    await restart('real');
    expect(s().data.grades[0].value).toBe(2);
  });

  it('ungültige Noteneingaben werden abgelehnt', () => {
    const r = saveGrade({ subjectId: 'ma', value: 7, raw: '7', date: past(1), title: '', type: 'test', weight: -1 });
    expect(r.ok).toBe(false);
    expect(s().data.grades).toHaveLength(0);
  });

  it('Maßnahmenstufe wird beim Neuladen nicht doppelt ausgelöst', async () => {
    for (let i = 0; i < 3; i++) expect(saveCard({ date: past(10 - i), reason: `Grund ${i}`, category: 'stoerung', subjectId: null }).ok).toBe(true);
    expect(s().data.measures).toHaveLength(1);
    expect(s().data.measures[0]).toMatchObject({ level: 3, decision: 'auto' });
    await new Promise((res) => setTimeout(res, 50));
    for (let i = 0; i < 3; i++) await restart('real');
    expect(s().data.measures).toHaveLength(1);
    s().undo();
  });

  it('Ferienentscheidung: einmal je Ferien, rückgängig machbar', () => {
    const holidays = s().data.holidays.filter((h) => ['herbst', 'weihnachten', 'winter', 'ostern'].includes(h.type) && h.end < today);
    if (!holidays.length) return; // je nach Datum keine vergangenen Ferien vorhanden
    const h = holidays[holidays.length - 1];
    saveCard({ date: addDays(h.start, -3), reason: 'x', category: 'laut', subjectId: null });
    saveCard({ date: addDays(h.start, -2), reason: 'y', category: 'laut', subjectId: null });
    expect(getDerived(s().data, today).pendingHolidays.map((p) => p.holiday.id)).toContain(h.id);
    const date = addDays(h.end, 2);
    expect(recordRemoval(h.id, 2, date).ok).toBe(true);
    expect(recordRemoval(h.id, 1, date).ok).toBe(false);
    expect(getDerived(s().data, today).timeline.active).toBe(0);
    s().undo();
    expect(getDerived(s().data, today).timeline.active).toBe(2);
  });

  it('Joker: doppelte Nutzung verhindert, Korrektur möglich', () => {
    const term = getDerived(s().data, today).currentTerm!;
    const base = { type: 'test' as const, termId: term.id, subjectId: 'en', title: 'Vokabeltest', originalDate: today, usedAt: today };
    const first = saveJoker(base);
    expect(first.ok).toBe(true);
    const second = saveJoker({ ...base, title: 'Zweiter' });
    expect(second.ok).toBe(false);
    revokeJoker(first.ok ? first.id! : '');
    expect(saveJoker({ ...base, title: 'Nach Korrektur' }).ok).toBe(true);
    expect(s().data.jokers).toHaveLength(2);
  });

  it('Prüfungsnote übernehmen ohne doppelte Einträge', () => {
    const e = saveExam({ subjectId: 'ma', type: 'klassenarbeit', date: past(2), title: 'KA 1', checklist: [] });
    if (!e.ok) throw new Error(e.errors.join());
    expect(transferExamGrade(e.id!, 2, '2').ok).toBe(true);
    expect(transferExamGrade(e.id!, 3, '3').ok).toBe(true);
    const linked = s().data.grades.filter((g) => g.examId === e.id);
    expect(linked).toHaveLength(1);
    expect(linked[0].value).toBe(3);
    expect(linked[0].type).toBe('klassenarbeit');
  });

  it('Fremdsprache bestimmt, welches Fach in den Durchschnitt einfließt', () => {
    setLanguage('lat');
    const subj = (id: string) => s().data.subjects.find((x) => x.id === id)!;
    expect(subj('lat').enrolled).toBe(true);
    expect(subj('frz').enrolled).toBe(false);
    expect(subj('spa').enrolled).toBe(false);
    saveGrade({ subjectId: 'frz', value: 6, raw: '6', date: past(1), title: 'x', type: 'test', weight: null });
    saveGrade({ subjectId: 'de', value: 2, raw: '2', date: past(1), title: 'y', type: 'test', weight: null });
    expect(getDerived(s().data, today).allAverage).toBe(2);
  });

  it('Demo-Daten werden nie mit echten Daten vermischt', async () => {
    saveGrade({ subjectId: 'de', value: 1, raw: '1', date: past(1), title: 'Echt', type: 'test', weight: null });
    await new Promise((res) => setTimeout(res, 50));
    await s().switchMode('demo');
    expect(s().mode).toBe('demo');
    expect(s().data.grades.some((g) => g.title === 'Echt')).toBe(false);
    expect(s().data.grades.length).toBeGreaterThan(10);
    await s().switchMode('real');
    expect(s().data.grades).toHaveLength(1);
    expect(s().data.grades[0].title).toBe('Echt');
  });

  it('Import ersetzt Daten erst nach Validierung und ist rückgängig machbar', async () => {
    saveGrade({ subjectId: 'de', value: 1, raw: '1', date: past(1), title: 'Vorher', type: 'test', weight: null });
    const exported = buildExport({ ...s().data, grades: [] }, 'real', new Date().toISOString());
    const bad = validateImport('{"app":"school-hub","version":1,"data":{"grades":"x"}}', today);
    expect(bad.ok).toBe(false);
    expect(s().data.grades).toHaveLength(1);
    const res = validateImport(JSON.stringify(exported), today);
    expect(res.ok).toBe(true);
    await s().replaceAll(res.data!, 'Import');
    expect(s().data.grades).toHaveLength(0);
    s().undo();
    expect(s().data.grades).toHaveLength(1);
  });

  it('Zurücksetzen aller Daten', async () => {
    saveGrade({ subjectId: 'de', value: 1, raw: '1', date: past(1), title: 'Weg', type: 'test', weight: null });
    await s().resetAll();
    expect(s().data.grades).toHaveLength(0);
    await restart('real');
    expect(s().data.grades).toHaveLength(0);
    expect(s().data.lessons.length).toBeGreaterThan(30);
  });
});
