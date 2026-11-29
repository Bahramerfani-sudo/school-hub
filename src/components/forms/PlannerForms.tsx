import { useMemo, useState } from 'react';
import { CalendarClock, Check, Pencil, Plus, Ticket, Trash2, X } from 'lucide-react';
import { EXAM_TYPE_LABEL, JOKER_TYPE_LABEL, PRIORITY_LABEL } from '../../domain/constants';
import { addDays, berlinToEpoch, formatDate, formatDuration, relativeDay } from '../../domain/dates';
import { formatAverage, nearestTerm, parseGradeInput, termLabel } from '../../domain/grades';
import { jokerForExam, jokerState } from '../../domain/jokers';
import { examPhase, examProgress, gradeForExam } from '../../domain/planner';
import { nextLessonDate, sortedPeriods } from '../../domain/timetable';
import type { Exam, ExamType, Homework, HomeworkStatus, JokerType, JokerUsage, Priority } from '../../domain/types';
import {
  deleteExam,
  deleteHomework,
  revokeJoker,
  saveExam,
  saveHomework,
  saveJoker,
  setExamProgress,
  transferExamGrade,
  updateChecklist,
  type ExamDraft,
  type HomeworkDraft,
} from '../../data/actions';
import { useStore } from '../../data/store';
import { useDerived, useNow } from '../../lib/hooks';
import { uid } from '../../lib/id';
import { Dialog, ConfirmDialog } from '../ui/Dialog';
import { Badge, Button, Checkbox, Field, IconButton, Input, ProgressRing, Segmented, Select, Textarea } from '../ui/primitives';
import { GradeBadge, SubjectIcon } from '../ui/bits';
import { ErrorList } from './GradeForm';
import { GradePicker } from './GradePicker';
import { openDialog } from './dialogs';

function SubjectSelect({ id, value, onChange, gradedOnly }: { id: string; value: string; onChange: (v: string) => void; gradedOnly?: boolean }) {
  const subjects = useStore((s) => s.data.subjects)
    .filter((s) => !s.archived && (!gradedOnly || s.graded) && (s.enrolled || s.id === value))
    .sort((a, b) => a.order - b.order);
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      {!value && <option value="">Fach wählen …</option>}
      {subjects.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
        </option>
      ))}
    </Select>
  );
}

// ---------------------------------------------------------------------------
// Hausaufgaben
// ---------------------------------------------------------------------------

export function HomeworkFormDialog({ homework, defaults, onClose }: { homework?: Homework; defaults?: Partial<HomeworkDraft>; onClose: () => void }) {
  const d = useDerived();
  const [subjectId, setSubjectId] = useState(homework?.subjectId ?? defaults?.subjectId ?? '');
  const [title, setTitle] = useState(homework?.title ?? defaults?.title ?? '');
  const [description, setDescription] = useState(homework?.description ?? '');
  const [dueDate, setDueDate] = useState(homework?.dueDate ?? defaults?.dueDate ?? addDays(d.today, 1));
  const [priority, setPriority] = useState<Priority>(homework?.priority ?? 'mittel');
  const [minutes, setMinutes] = useState(homework?.estimatedMinutes != null ? String(homework.estimatedMinutes) : '');
  const [status, setStatus] = useState<HomeworkStatus>(homework?.status ?? 'offen');
  const [note, setNote] = useState(homework?.note ?? '');
  const [errors, setErrors] = useState<string[]>([]);
  const nextLesson = subjectId ? nextLessonDate(subjectId, d.today, d.timetable) : null;

  const submit = () => {
    const m = minutes.trim() ? Number(minutes) : null;
    if (m != null && !Number.isFinite(m)) return setErrors(['Der Zeitaufwand muss eine Zahl (Minuten) sein.']);
    const res = saveHomework({ id: homework?.id, subjectId, title, description: description.trim(), dueDate, priority, estimatedMinutes: m, status, note: note.trim() });
    if (!res.ok) return setErrors(res.errors);
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={homework ? 'Hausaufgabe bearbeiten' : 'Hausaufgabe eintragen'}
      size="lg"
      footer={
        <>
          {homework && (
            <Button
              variant="ghost"
              icon={Trash2}
              className="mr-auto text-bad hover:text-bad"
              onClick={() => {
                deleteHomework(homework.id);
                onClose();
              }}
            >
              Löschen
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
          <Button variant="primary" onClick={submit}>
            Speichern
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Fach" htmlFor="hw-subject">
            <SubjectSelect id="hw-subject" value={subjectId} onChange={setSubjectId} />
          </Field>
          <Field label="Titel" htmlFor="hw-title">
            <Input id="hw-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="z. B. Buch S. 42 Nr. 3" maxLength={160} />
          </Field>
        </div>
        <Field label="Abgabedatum" htmlFor="hw-due">
          <div className="flex flex-wrap items-center gap-2">
            <Input id="hw-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-auto min-w-[11rem]" />
            <Button size="sm" variant={dueDate === addDays(d.today, 1) ? 'soft' : 'ghost'} onClick={() => setDueDate(addDays(d.today, 1))}>
              Morgen
            </Button>
            {nextLesson && (
              <Button size="sm" variant={dueDate === nextLesson ? 'soft' : 'ghost'} onClick={() => setDueDate(nextLesson)}>
                Nächste Stunde ({formatDate(nextLesson, 'weekdayDay')})
              </Button>
            )}
            <Button size="sm" variant={dueDate === addDays(d.today, 7) ? 'soft' : 'ghost'} onClick={() => setDueDate(addDays(d.today, 7))}>
              In einer Woche
            </Button>
          </div>
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Priorität">
            <Segmented label="Priorität" value={priority} onChange={setPriority} options={(['niedrig', 'mittel', 'hoch'] as Priority[]).map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))} />
          </Field>
          <Field label="Status">
            <Segmented
              label="Status"
              value={status}
              onChange={setStatus}
              options={[
                { value: 'offen', label: 'Offen' },
                { value: 'in_bearbeitung', label: 'In Arbeit' },
                { value: 'erledigt', label: 'Erledigt' },
              ]}
            />
          </Field>
        </div>
        <Field label="Geschätzter Zeitaufwand (Minuten)" htmlFor="hw-min" optional>
          <div className="flex flex-wrap items-center gap-2">
            <Input id="hw-min" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/[^\d]/g, ''))} className="w-28" />
            {[15, 30, 45, 60].map((m) => (
              <Button key={m} size="sm" variant={minutes === String(m) ? 'soft' : 'ghost'} onClick={() => setMinutes(String(m))}>
                {m} Min.
              </Button>
            ))}
          </div>
        </Field>
        <Field label="Beschreibung" htmlFor="hw-desc" optional>
          <Textarea id="hw-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
        </Field>
        <Field label="Persönliche Notizen" htmlFor="hw-note" optional>
          <Textarea id="hw-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        </Field>
        <ErrorList errors={errors} />
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Prüfungen
// ---------------------------------------------------------------------------

export function ExamFormDialog({ exam, defaults, onClose }: { exam?: Exam; defaults?: Partial<ExamDraft>; onClose: () => void }) {
  const data = useStore((s) => s.data);
  const d = useDerived();
  const [subjectId, setSubjectId] = useState(exam?.subjectId ?? defaults?.subjectId ?? '');
  const [type, setType] = useState<ExamType>(exam?.type ?? defaults?.type ?? 'klassenarbeit');
  const [date, setDate] = useState(exam?.date ?? defaults?.date ?? addDays(d.today, 7));
  const [time, setTime] = useState(exam?.time ?? '');
  const [title, setTitle] = useState(exam?.title ?? defaults?.title ?? '');
  const [topic, setTopic] = useState(exam?.topic ?? '');
  const [material, setMaterial] = useState(exam?.material ?? '');
  const [target, setTarget] = useState(exam?.targetGrade != null ? String(exam.targetGrade) : '');
  const [makeupDate, setMakeupDate] = useState(exam?.makeupDate ?? '');
  const [makeupTime, setMakeupTime] = useState(exam?.makeupTime ?? '');
  const [note, setNote] = useState(exam?.note ?? '');
  const [errors, setErrors] = useState<string[]>([]);
  const periods = sortedPeriods(data.periods).filter((p) => p.start);

  const submit = () => {
    const res = saveExam({
      id: exam?.id,
      subjectId,
      type,
      date,
      time: time || null,
      title: title.trim() || `${EXAM_TYPE_LABEL[type]} ${data.subjects.find((s) => s.id === subjectId)?.name ?? ''}`.trim(),
      topic: topic.trim(),
      material: material.trim(),
      checklist: exam?.checklist ?? [],
      manualProgress: exam?.manualProgress ?? null,
      targetGrade: target ? Number(target) : null,
      resultRaw: exam?.resultRaw ?? null,
      resultValue: exam?.resultValue ?? null,
      makeupDate: makeupDate || null,
      makeupTime: makeupTime || null,
      note: note.trim(),
    });
    if (!res.ok) return setErrors(res.errors);
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={exam ? 'Prüfung bearbeiten' : type === 'test' ? 'Test eintragen' : 'Klassenarbeit eintragen'}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
          <Button variant="primary" onClick={submit}>
            Speichern
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Prüfungsart">
          <Segmented label="Prüfungsart" value={type} onChange={setType} options={[{ value: 'klassenarbeit', label: 'Klassenarbeit' }, { value: 'test', label: 'Test' }]} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Fach" htmlFor="ex-subject">
            <SubjectSelect id="ex-subject" value={subjectId} onChange={setSubjectId} gradedOnly />
          </Field>
          <Field label="Titel" htmlFor="ex-title" optional>
            <Input id="ex-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={EXAM_TYPE_LABEL[type]} maxLength={140} />
          </Field>
          <Field label="Datum" htmlFor="ex-date">
            <Input id="ex-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Uhrzeit" htmlFor="ex-time" optional>
            <div className="flex gap-2">
              <Input id="ex-time" type="time" value={time ?? ''} onChange={(e) => setTime(e.target.value)} />
              <Select aria-label="Block übernehmen" value="" onChange={(e) => e.target.value && setTime(e.target.value)} className="w-32">
                <option value="">Block …</option>
                {periods.map((p) => (
                  <option key={p.id} value={p.start ?? ''}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </div>
          </Field>
          <Field label="Thema" htmlFor="ex-topic" optional>
            <Input id="ex-topic" value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={160} />
          </Field>
          <Field label="Angestrebte Note" htmlFor="ex-target" optional>
            <Select id="ex-target" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Keine Angabe</option>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Lernstoff" htmlFor="ex-material" optional>
          <Textarea id="ex-material" value={material} onChange={(e) => setMaterial(e.target.value)} rows={3} placeholder="Seiten, Arbeitsblätter, Themen …" />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Nachschreibtermin" htmlFor="ex-makeup" optional>
            <Input id="ex-makeup" type="date" value={makeupDate ?? ''} onChange={(e) => setMakeupDate(e.target.value)} />
          </Field>
          <Field label="Uhrzeit Nachschreiben" htmlFor="ex-makeup-time" optional>
            <Input id="ex-makeup-time" type="time" value={makeupTime ?? ''} onChange={(e) => setMakeupTime(e.target.value)} />
          </Field>
        </div>
        <Field label="Persönliche Notizen" htmlFor="ex-note" optional>
          <Textarea id="ex-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        </Field>
        <ErrorList errors={errors} />
      </div>
    </Dialog>
  );
}

export function ExamDetailDialog({ examId, onClose }: { examId: string; onClose: () => void }) {
  const data = useStore((s) => s.data);
  const d = useDerived();
  const now = useNow(1000);
  const exam = data.exams.find((e) => e.id === examId);
  const [newItem, setNewItem] = useState('');
  const [raw, setRaw] = useState(() => (exam ? gradeForExam(exam.id, data.grades)?.raw ?? exam.resultRaw ?? '' : ''));
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const opts = { plusMinus: data.settings.grading.plusMinus, allowDecimals: data.settings.grading.allowDecimals };
  const linkedGrade = exam ? gradeForExam(exam.id, data.grades) : null;
  const joker = exam ? jokerForExam(exam.id, data.jokers) : null;
  const term = exam ? nearestTerm(data.settings.terms, exam.date) : null;
  const jokerAvailable = useMemo(() => (exam && term ? jokerState(term.id, data.jokers)[exam.type].available : false), [exam, term, data.jokers]);
  if (!exam) return null;
  const subject = d.subjectMap.get(exam.subjectId);
  const phase = examPhase(exam, d.today, data.grades, data.jokers);
  const effDate = joker ? exam.makeupDate ?? joker.makeupDate ?? null : exam.date;
  const effTime = joker ? exam.makeupTime ?? joker.makeupTime ?? null : exam.time ?? null;
  const target = effDate ? berlinToEpoch(effDate, effTime ?? '08:00') : null;
  const progress = examProgress(exam);

  const toggle = (id: string) => updateChecklist(exam.id, exam.checklist.map((c) => (c.id === id ? { ...c, done: !c.done } : c)));
  const remove = (id: string) => updateChecklist(exam.id, exam.checklist.filter((c) => c.id !== id));
  const add = () => {
    if (!newItem.trim()) return;
    updateChecklist(exam.id, [...exam.checklist, { id: uid('ci'), text: newItem.trim(), done: false }]);
    setNewItem('');
  };
  const transfer = () => {
    const p = parseGradeInput(raw, opts);
    if (!p.ok) return setGradeError(p.error);
    setGradeError(null);
    const res = transferExamGrade(exam.id, p.value, p.raw);
    if (!res.ok) setGradeError(res.errors.join(' '));
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={exam.title}
      description={`${EXAM_TYPE_LABEL[exam.type]} in ${subject?.name ?? '–'}`}
      footer={
        <>
          <Button variant="ghost" icon={Trash2} className="mr-auto text-bad hover:text-bad" onClick={() => setConfirmDelete(true)}>
            Löschen
          </Button>
          <Button variant="secondary" icon={Pencil} onClick={() => openDialog({ kind: 'exam', exam })}>
            Bearbeiten
          </Button>
          <Button variant="primary" onClick={onClose}>
            Fertig
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-4">
          <SubjectIcon subject={subject} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold text-ink">
              {formatDate(exam.date, 'long')}
              {exam.time ? `, ${exam.time} Uhr` : ''}
            </div>
            <div className="text-[13px] text-ink-3">
              {phase === 'benotet' && 'Benotet'}
              {phase === 'geplant' && target && `Noch ${formatDuration(target - now)}`}
              {phase === 'heute' && 'Heute'}
              {phase === 'nachschreiben' && (effDate ? `Nachschreiben am ${formatDate(effDate)}${effTime ? `, ${effTime} Uhr` : ''}` : 'Nachschreibtermin noch offen')}
              {phase === 'vorbei' && 'Termin ist vorbei – trage die Note ein.'}
            </div>
          </div>
          {exam.targetGrade != null && <Badge tone="accent">Ziel: {exam.targetGrade}</Badge>}
        </div>

        {(exam.topic || exam.material) && (
          <div className="space-y-1 text-[14px]">
            {exam.topic && (
              <p>
                <span className="text-ink-3">Thema: </span>
                {exam.topic}
              </p>
            )}
            {exam.material && <p className="whitespace-pre-wrap text-ink-2">{exam.material}</p>}
          </div>
        )}

        <section aria-labelledby="checklist-title">
          <div className="mb-3 flex items-center gap-4">
            <ProgressRing value={progress} size={52} stroke={5}>
              <span className="text-[12px] font-bold tnum">{Math.round(progress * 100)}%</span>
            </ProgressRing>
            <div>
              <h3 id="checklist-title" className="text-[15px] font-semibold">
                Lern-Checkliste
              </h3>
              <p className="text-[13px] text-ink-3">{exam.checklist.length ? `${exam.checklist.filter((c) => c.done).length} von ${exam.checklist.length} erledigt` : 'Lege Lernschritte an oder schätze deinen Fortschritt.'}</p>
            </div>
          </div>
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {exam.checklist.map((c) => (
              <li key={c.id} className="flex items-center gap-2 px-3 py-2">
                <Checkbox checked={c.done} onChange={() => toggle(c.id)} label={<span className={c.done ? 'text-ink-3 line-through' : ''}>{c.text}</span>} className="flex-1" />
                <IconButton icon={X} label={`„${c.text}“ entfernen`} size="sm" onClick={() => remove(c.id)} />
              </li>
            ))}
            <li className="flex items-center gap-2 p-2">
              <Input
                aria-label="Neuer Lernschritt"
                value={newItem}
                onChange={(e) => setNewItem(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    add();
                  }
                }}
                placeholder="Lernschritt hinzufügen …"
                className="h-9 border-transparent bg-transparent hover:border-line"
              />
              <IconButton icon={Plus} label="Lernschritt hinzufügen" variant="soft" size="sm" onClick={add} />
            </li>
          </ul>
          {!exam.checklist.length && (
            <div className="mt-3 flex items-center gap-3">
              <label htmlFor="manual-progress" className="text-[13px] text-ink-2">
                Fortschritt
              </label>
              <input id="manual-progress" type="range" min={0} max={100} step={10} value={exam.manualProgress ?? 0} onChange={(e) => setExamProgress(exam.id, Number(e.target.value))} className="flex-1 accent-[var(--c-accent)]" />
              <span className="w-10 text-right text-[13px] tnum">{exam.manualProgress ?? 0}%</span>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-line p-4" aria-labelledby="joker-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Ticket className="size-5 text-ink-3" aria-hidden />
              <div>
                <h3 id="joker-title" className="text-[14px] font-semibold">
                  Joker &amp; Nachschreiben
                </h3>
                <p className="text-[13px] text-ink-3">
                  {joker
                    ? `${JOKER_TYPE_LABEL[joker.type]} eingesetzt am ${formatDate(joker.usedAt)}.`
                    : jokerAvailable
                      ? `Dein ${JOKER_TYPE_LABEL[exam.type]} für ${termLabel(term)} ist noch verfügbar.`
                      : `Der ${JOKER_TYPE_LABEL[exam.type]} für ${termLabel(term)} ist bereits verbraucht.`}
                </p>
              </div>
            </div>
            {joker ? (
              <Button size="sm" variant="ghost" onClick={() => revokeJoker(joker.id, 'Über die Prüfung korrigiert')}>
                Nutzung zurücknehmen
              </Button>
            ) : (
              <Button size="sm" variant="soft" icon={Ticket} disabled={!jokerAvailable || !!linkedGrade} onClick={() => openDialog({ kind: 'joker', type: exam.type, examId: exam.id })}>
                Joker einsetzen
              </Button>
            )}
          </div>
          {(exam.makeupDate || joker?.makeupDate) && (
            <p className="mt-3 flex items-center gap-2 text-[13.5px] text-ink-2">
              <CalendarClock className="size-4 text-ink-3" aria-hidden />
              Nachschreibtermin: {formatDate(exam.makeupDate ?? joker?.makeupDate)} ({relativeDay((exam.makeupDate ?? joker?.makeupDate) as string, d.today)})
            </p>
          )}
        </section>

        <section aria-labelledby="result-title">
          <h3 id="result-title" className="mb-1 text-[15px] font-semibold">
            Erreichte Note
          </h3>
          <p className="mb-3 text-[13px] text-ink-3">
            {linkedGrade ? 'Die Note ist im Notensystem eingetragen. Eine Änderung aktualisiert denselben Eintrag – es entsteht kein Duplikat.' : 'Übernimm die erhaltene Note direkt in deine Noten.'}
          </p>
          <GradePicker value={raw} onChange={setRaw} options={opts} error={gradeError} />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button variant="primary" icon={Check} onClick={transfer} disabled={!raw}>
              {linkedGrade ? 'Note aktualisieren' : 'In Noten übernehmen'}
            </Button>
            {linkedGrade && (
              <span className="inline-flex items-center gap-2 text-[13px] text-ink-3">
                Eingetragen: <GradeBadge value={linkedGrade.value} raw={linkedGrade.raw} size="sm" />
                {exam.targetGrade != null && <span>Ziel {exam.targetGrade} {linkedGrade.value <= exam.targetGrade ? 'erreicht' : `verfehlt um ${formatAverage(linkedGrade.value - exam.targetGrade)}`}</span>}
              </span>
            )}
          </div>
        </section>
        {exam.note && <p className="whitespace-pre-wrap rounded-2xl bg-sunken px-4 py-3 text-[13.5px] text-ink-2">{exam.note}</p>}
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Prüfung löschen?"
        danger
        confirmLabel="Prüfung löschen"
        onConfirm={() => {
          deleteExam(exam.id);
          onClose();
        }}
      >
        Die Prüfung wird entfernt. Bereits übernommene Noten bleiben erhalten. Du kannst das Löschen danach rückgängig machen.
      </ConfirmDialog>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Joker
// ---------------------------------------------------------------------------

export function JokerFormDialog({ usage, type: presetType, examId: presetExam, onClose }: { usage?: JokerUsage; type?: JokerType; examId?: string; onClose: () => void }) {
  const data = useStore((s) => s.data);
  const d = useDerived();
  const presetExamObj = presetExam ? data.exams.find((e) => e.id === presetExam) : undefined;
  const [type, setType] = useState<JokerType>(usage?.type ?? presetType ?? presetExamObj?.type ?? 'klassenarbeit');
  const [examId, setExamId] = useState(usage?.examId ?? presetExam ?? '');
  const linked = data.exams.find((e) => e.id === examId);
  const [subjectId, setSubjectId] = useState(usage?.subjectId ?? linked?.subjectId ?? '');
  const [title, setTitle] = useState(usage?.title ?? linked?.title ?? '');
  const [originalDate, setOriginalDate] = useState(usage?.originalDate ?? linked?.date ?? d.today);
  const [usedAt, setUsedAt] = useState(usage?.usedAt ?? d.today);
  const [makeupDate, setMakeupDate] = useState(usage?.makeupDate ?? linked?.makeupDate ?? '');
  const [makeupTime, setMakeupTime] = useState(usage?.makeupTime ?? linked?.makeupTime ?? '');
  const [termId, setTermId] = useState(usage?.termId ?? nearestTerm(data.settings.terms, linked?.date ?? d.today)?.id ?? d.currentTerm?.id ?? '');
  const [note, setNote] = useState(usage?.note ?? '');
  const [errors, setErrors] = useState<string[]>([]);
  const exams = data.exams.filter((e) => e.type === type && (!data.jokers.some((j) => j.examId === e.id && !j.revokedAt) || e.id === usage?.examId)).sort((a, b) => b.date.localeCompare(a.date));

  const pickExam = (id: string) => {
    setExamId(id);
    const e = data.exams.find((x) => x.id === id);
    if (e) {
      setSubjectId(e.subjectId);
      setTitle(e.title);
      setOriginalDate(e.date);
      setTermId(nearestTerm(data.settings.terms, e.date)?.id ?? termId);
      if (e.makeupDate) setMakeupDate(e.makeupDate);
    }
  };

  const submit = () => {
    const res = saveJoker({
      id: usage?.id,
      type,
      termId,
      subjectId,
      title: title.trim(),
      originalDate,
      usedAt,
      makeupDate: makeupDate || null,
      makeupTime: makeupTime || null,
      note: note.trim(),
      examId: examId || null,
    });
    if (!res.ok) return setErrors(res.errors);
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={usage ? 'Joker-Eintrag bearbeiten' : `${JOKER_TYPE_LABEL[type]} einsetzen`}
      description="Mit einem Joker schreibst du eine Klassenarbeit bzw. einen Test nach."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
          <Button variant="primary" icon={Ticket} onClick={submit}>
            {usage ? 'Speichern' : 'Joker einsetzen'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!usage && !presetType && (
          <Field label="Joker">
            <Segmented
              label="Joker-Typ"
              value={type}
              onChange={(t) => {
                setType(t);
                setExamId('');
              }}
              options={[
                { value: 'klassenarbeit', label: 'Klassenarbeit' },
                { value: 'test', label: 'Test' },
              ]}
            />
          </Field>
        )}
        <Field label={type === 'test' ? 'Verknüpfter Test' : 'Verknüpfte Klassenarbeit'} htmlFor="j-exam" optional hint={`Nur ${type === 'test' ? 'Tests' : 'Klassenarbeiten'} können gewählt werden.`}>
          <Select id="j-exam" value={examId} onChange={(e) => pickExam(e.target.value)}>
            <option value="">Keine Verknüpfung</option>
            {exams.map((e) => (
              <option key={e.id} value={e.id}>
                {formatDate(e.date)} – {e.title} ({d.subjectName(e.subjectId)})
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Fach" htmlFor="j-subject">
            <SubjectSelect id="j-subject" value={subjectId} onChange={setSubjectId} gradedOnly />
          </Field>
          <Field label={type === 'test' ? 'Titel des Tests' : 'Titel der Klassenarbeit'} htmlFor="j-title">
            <Input id="j-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} />
          </Field>
          <Field label="Ursprünglicher Termin" htmlFor="j-orig">
            <Input id="j-orig" type="date" value={originalDate} onChange={(e) => setOriginalDate(e.target.value)} />
          </Field>
          <Field label="Datum der Joker-Nutzung" htmlFor="j-used">
            <Input id="j-used" type="date" value={usedAt} onChange={(e) => setUsedAt(e.target.value)} />
          </Field>
          <Field label="Neuer Nachschreibtermin" htmlFor="j-makeup" optional>
            <Input id="j-makeup" type="date" value={makeupDate ?? ''} onChange={(e) => setMakeupDate(e.target.value)} />
          </Field>
          <Field label="Uhrzeit" htmlFor="j-makeup-time" optional>
            <Input id="j-makeup-time" type="time" value={makeupTime ?? ''} onChange={(e) => setMakeupTime(e.target.value)} />
          </Field>
          <Field label="Schulhalbjahr" htmlFor="j-term" hint="Pro Halbjahr gibt es je einen Joker.">
            <Select id="j-term" value={termId} onChange={(e) => setTermId(e.target.value)}>
              {data.settings.terms.map((t) => (
                <option key={t.id} value={t.id}>
                  {termLabel(t)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Persönliche Notiz" htmlFor="j-note" optional>
          <Textarea id="j-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        </Field>
        <ErrorList errors={errors} />
      </div>
    </Dialog>
  );
}
