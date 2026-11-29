import { REMOVAL_HOLIDAY_TYPES } from './constants';
import { addDays, diffDays, minDate } from './dates';
import { firstSchoolDayAfter, isSchoolDay } from './calendar';
import { nearestTerm } from './grades';
import { createInitialData } from './seed';
import type { AppData, AssessmentType, Exam, Grade, Homework, ISODate, YellowCard } from './types';

/** Deterministischer Zufallsgenerator, damit der Demo-Modus reproduzierbar ist. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Erzeugt klar gekennzeichnete Beispieldaten. Sie werden in einer eigenen Datenbank gespeichert
 * und niemals mit echten Daten vermischt.
 */
export function createDemoData(today: ISODate, nowTs: string): AppData {
  const data = createInitialData(today, nowTs);
  const rnd = mulberry32(20261128);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rnd() * arr.length)];
  let seq = 0;
  const id = (p: string) => `demo-${p}-${++seq}`;

  data.settings.profile = { name: 'Alex', className: '8b', school: 'Demo-Schule', avatar: { kind: 'emoji', value: '🦊' } };
  data.settings.groups = { language: 'spa1', elective: 'wpmu5', electiveName: 'Medienwerkstatt', support: ['mafoe'] };
  data.settings.onboarded = true;
  data.settings.grading.plusMinus.enabled = true;
  data.settings.grading.overallTarget = 2.3;
  for (const s of data.subjects) if (s.kind === 'language') s.enrolled = s.id === 'spa';

  const term = nearestTerm(data.settings.terms, today) ?? data.settings.terms[0];
  data.settings.trackingStart = term.start;
  const holidays = data.holidays;
  const end = minDate(addDays(today, -1), term.end);
  const span = Math.max(1, diffDays(end, term.start));

  const schoolDayBetween = (from: ISODate, to: ISODate): ISODate => {
    const range = Math.max(0, diffDays(to, from));
    for (let tries = 0; tries < 40; tries++) {
      const d = addDays(from, Math.floor(rnd() * (range + 1)));
      if (isSchoolDay(d, holidays, data.events)) return d;
    }
    return from;
  };

  // Noten
  const ability: Record<string, number> = { de: 2.3, ma: 2.6, en: 1.9, bio: 2.1, phy: 3.0, che: 2.8, ge: 2.2, inf: 1.6, ku: 1.8, sp: 1.7, awt: 2.4, spa: 2.5, wpu: 1.9 };
  const types: AssessmentType[] = ['test', 'muendlich', 'test', 'klassenarbeit', 'muendlich', 'vortrag', 'hausaufgabe', 'praktisch'];
  const titles: Record<AssessmentType, string> = {
    klassenarbeit: 'Klassenarbeit',
    test: 'Kurztest',
    muendlich: 'Mündliche Note',
    vortrag: 'Vortrag',
    praesentation: 'Präsentation',
    projekt: 'Projekt',
    hausaufgabe: 'Hausaufgabenkontrolle',
    praktisch: 'Praktische Übung',
    sonstige: 'Sonstige Leistung',
  };
  const toRaw = (v: number): { value: number; raw: string } => {
    const base = Math.min(6, Math.max(1, Math.round(v)));
    const diff = v - base;
    if (diff <= -0.2 && base > 1) return { value: base - 0.25, raw: `${base}+` };
    if (diff >= 0.2 && base < 6) return { value: base + 0.25, raw: `${base}-` };
    return { value: base, raw: String(base) };
  };
  for (const [subjectId, mean] of Object.entries(ability)) {
    const n = 3 + Math.floor(rnd() * 4);
    for (let i = 0; i < n; i++) {
      const type = subjectId === 'sp' ? pick<AssessmentType>(['praktisch', 'praktisch', 'muendlich']) : pick(types);
      const date = schoolDayBetween(term.start, addDays(term.start, Math.floor((span * (i + 1)) / n)));
      const { value, raw } = toRaw(mean + (rnd() - 0.5) * 1.6);
      const g: Grade = {
        id: id('g'),
        subjectId,
        value,
        raw,
        date: minDate(date, end),
        title: titles[type],
        topic: '',
        type,
        weight: null,
        points: type === 'test' ? Math.round(10 + rnd() * 10) : null,
        maxPoints: type === 'test' ? 20 : null,
        note: '',
        termId: term.id,
        examId: null,
        createdAt: nowTs,
        updatedAt: nowTs,
      };
      if (g.points != null && g.maxPoints != null) g.points = Math.min(g.points, g.maxPoints);
      data.grades.push(g);
    }
  }

  // Gelbe Karten inkl. Ferienentscheidung
  const card = (date: ISODate, reason: string, category: YellowCard['category'], subjectId: string | null, teacher: string): YellowCard => ({
    id: id('c'),
    date,
    time: '10:30',
    reason,
    category,
    subjectId,
    teacher,
    description: '',
    note: '',
    termId: term.id,
    createdAt: `${date}T09:00:00.000Z`,
    updatedAt: nowTs,
  });
  const lastRemovalHoliday = [...holidays]
    .filter((h) => REMOVAL_HOLIDAY_TYPES.includes(h.type) && h.end < today && h.start >= term.start)
    .sort((a, b) => b.end.localeCompare(a.end))[0];
  if (lastRemovalHoliday) {
    const before = addDays(lastRemovalHoliday.start, -1);
    data.cards.push(
      card(schoolDayBetween(term.start, addDays(term.start, 14)), 'Störung im Unterricht', 'stoerung', 'ma', 'WA'),
      card(schoolDayBetween(addDays(term.start, 15), addDays(term.start, 30)), 'Handy im Unterricht benutzt', 'geraet', 'en', 'HER'),
      card(schoolDayBetween(addDays(term.start, 31), before), 'Zu laut in der Pause', 'laut', null, 'MÖH'),
    );
    const removalDate = firstSchoolDayAfter(lastRemovalHoliday.end, holidays, data.events);
    data.cardRemovals.push({
      id: id('r'),
      holidayId: lastRemovalHoliday.id,
      holidayType: lastRemovalHoliday.type,
      holidayName: lastRemovalHoliday.name,
      count: 2,
      date: removalDate,
      note: 'Nach den Ferien von der Klassenleitung gelöscht.',
      createdAt: `${removalDate}T08:00:00.000Z`,
    });
    if (removalDate < end) data.cards.push(card(schoolDayBetween(removalDate, end), 'Unterricht gestört', 'stoerung', 'phy', 'WUN'));
  } else {
    data.cards.push(card(schoolDayBetween(term.start, end), 'Störung im Unterricht', 'stoerung', 'ma', 'WA'));
  }

  // Prüfungen
  const exam = (subjectId: string, type: Exam['type'], date: ISODate, title: string, extra: Partial<Exam> = {}): Exam => ({
    id: id('e'),
    subjectId,
    type,
    date,
    time: '08:15',
    title,
    topic: '',
    material: '',
    checklist: [],
    manualProgress: null,
    targetGrade: null,
    resultRaw: null,
    resultValue: null,
    makeupDate: null,
    makeupTime: null,
    note: '',
    createdAt: nowTs,
    updatedAt: nowTs,
    ...extra,
  });
  const nextSchool = (offset: number) => {
    let d = addDays(today, offset);
    for (let i = 0; i < 20 && !isSchoolDay(d, holidays, data.events); i++) d = addDays(d, 1);
    return d;
  };
  const mathKA = exam('ma', 'klassenarbeit', nextSchool(6), 'Klassenarbeit Lineare Funktionen', {
    topic: 'Lineare Funktionen',
    material: 'Buch S. 84–112, Arbeitsblätter 3–7',
    targetGrade: 2,
    checklist: [
      { id: id('ci'), text: 'Steigung und y-Achsenabschnitt wiederholen', done: true },
      { id: id('ci'), text: 'Übungsblatt 5 rechnen', done: true },
      { id: id('ci'), text: 'Textaufgaben üben', done: false },
      { id: id('ci'), text: 'Alte Klassenarbeit durchrechnen', done: false },
      { id: id('ci'), text: 'Fragen an Frau WA notieren', done: false },
    ],
  });
  const enTest = exam('en', 'test', nextSchool(10), 'Vocabulary Test Unit 3', { topic: 'Unit 3', manualProgress: 30 });
  const bioTest = exam('bio', 'test', schoolDayBetween(addDays(end, -10), end), 'Test Zellbiologie', { makeupDate: nextSchool(4), makeupTime: '13:35' });
  data.exams.push(mathKA, enTest, bioTest);
  data.jokers.push({
    id: id('j'),
    type: 'test',
    termId: term.id,
    subjectId: 'bio',
    title: bioTest.title,
    originalDate: bioTest.date,
    usedAt: bioTest.date,
    makeupDate: bioTest.makeupDate,
    makeupTime: '13:35',
    note: 'War krank – Nachschreiben vereinbart.',
    examId: bioTest.id,
    revokedAt: null,
    createdAt: nowTs,
    updatedAt: nowTs,
  });

  // Hausaufgaben
  const hw = (subjectId: string, title: string, dueOffset: number, status: Homework['status'], priority: Homework['priority'], minutes: number): Homework => {
    const dueDate = addDays(today, dueOffset);
    return {
      id: id('h'),
      subjectId,
      title,
      description: '',
      dueDate,
      priority,
      estimatedMinutes: minutes,
      status,
      completedAt: status === 'erledigt' ? `${addDays(dueDate, -1)}T16:00:00.000Z` : null,
      note: '',
      createdAt: nowTs,
      updatedAt: nowTs,
    };
  };
  data.homework.push(
    hw('de', 'Inhaltsangabe „Die Welle“ Kapitel 4', -6, 'erledigt', 'mittel', 45),
    hw('ma', 'Buch S. 98 Nr. 3–7', -4, 'erledigt', 'hoch', 30),
    hw('en', 'Vokabeln Unit 3 lernen', -3, 'erledigt', 'mittel', 20),
    hw('ge', 'Quellenanalyse vorbereiten', -2, 'erledigt', 'niedrig', 35),
    hw('phy', 'Versuchsprotokoll schreiben', -1, 'offen', 'hoch', 40),
    hw('ma', 'Übungsblatt 6', 1, 'in_bearbeitung', 'hoch', 30),
    hw('spa', 'Vokabeln Lektion 4', 3, 'offen', 'mittel', 20),
    hw('bio', 'Zellmodell skizzieren', 5, 'offen', 'niedrig', 25),
  );

  // Termine
  data.events.push(
    { id: id('ev'), title: 'Elternabend', date: nextSchool(12), allDay: false, time: '18:00', endTime: '19:30', category: 'veranstaltung', note: 'Aula', reminderMinutes: 60, createdAt: nowTs, updatedAt: nowTs },
    { id: id('ev'), title: 'Sportzeug mitnehmen', date: nextSchool(2), allDay: true, category: 'erinnerung', note: '', reminderMinutes: null, createdAt: nowTs, updatedAt: nowTs },
  );

  // Ziele
  data.goals.push(
    { id: id('goal'), title: 'Gesamtdurchschnitt von 2,3 erreichen', kind: 'overall_average', target: 2.3, scope: 'term', baseline: null, archived: false, createdAt: nowTs, updatedAt: nowTs },
    { id: id('goal'), title: 'Mathematik auf 2,0 verbessern', kind: 'subject_average', subjectId: 'ma', target: 2.0, scope: 'term', baseline: null, archived: false, createdAt: nowTs, updatedAt: nowTs },
    { id: id('goal'), title: '30 Tage ohne gelbe Karte', kind: 'no_cards', target: 30, archived: false, createdAt: nowTs, updatedAt: nowTs },
    { id: id('goal'), title: 'Alle Hausaufgaben dieser Woche erledigen', kind: 'homework_week', archived: false, createdAt: nowTs, updatedAt: nowTs },
    { id: id('goal'), title: 'Für die Mathe-Klassenarbeit vollständig vorbereitet sein', kind: 'exam_prepared', examId: mathKA.id, archived: false, createdAt: nowTs, updatedAt: nowTs },
  );

  data.lessonChanges.push({ id: id('lc'), date: nextSchool(1), periodId: 'p2', lessonId: null, type: 'raum', room: 'KR7a', note: 'Raumtausch', createdAt: nowTs });
  return data;
}
