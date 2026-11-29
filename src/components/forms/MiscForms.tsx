import { useMemo, useState } from 'react';
import { Archive, ArchiveRestore, Trash2 } from 'lucide-react';
import { ASSESSMENT_TYPES, EVENT_CATEGORY_LABEL, GROUP_CATEGORY_LABEL, HOLIDAY_TYPES, LESSON_CHANGE_LABEL, SUBJECT_COLORS } from '../../domain/constants';
import { formatDate, weekdayName } from '../../domain/dates';
import { GOAL_KINDS } from '../../domain/goals';
import { sortedPeriods } from '../../domain/timetable';
import type { AssessmentType, CalendarEvent, EventCategory, Goal, GoalKind, GroupCategory, Holiday, HolidayType, Lesson, LessonChange, LessonChangeType, Period, Subject } from '../../domain/types';
import {
  deleteEvent,
  deleteGoal,
  deleteHoliday,
  deleteLesson,
  deleteLessonChange,
  deletePeriod,
  deleteSubject,
  saveEvent,
  saveGoal,
  saveHoliday,
  saveLesson,
  saveLessonChange,
  savePeriod,
  saveSubject,
  setSubjectArchived,
  subjectUsage,
  type EventDraft,
  type GoalDraft,
} from '../../data/actions';
import { useStore } from '../../data/store';
import { useDerived } from '../../lib/hooks';
import { cn } from '../../lib/cn';
import { ConfirmDialog, Dialog } from '../ui/Dialog';
import { Button, Field, Input, Segmented, Select, Switch, Textarea } from '../ui/primitives';
import { Icon, SUBJECT_ICON_KEYS } from '../ui/icons';
import { ErrorList } from './GradeForm';

const numOrNull = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));

// ---------------------------------------------------------------------------
// Termine
// ---------------------------------------------------------------------------

export function EventFormDialog({ event, defaults, onClose }: { event?: CalendarEvent; defaults?: Partial<EventDraft>; onClose: () => void }) {
  const d = useDerived();
  const [title, setTitle] = useState(event?.title ?? defaults?.title ?? '');
  const [category, setCategory] = useState<EventCategory>(event?.category ?? defaults?.category ?? 'termin');
  const [date, setDate] = useState(event?.date ?? defaults?.date ?? d.today);
  const [endDate, setEndDate] = useState(event?.endDate ?? '');
  const [allDay, setAllDay] = useState(event?.allDay ?? defaults?.allDay ?? false);
  const [time, setTime] = useState(event?.time ?? '');
  const [endTime, setEndTime] = useState(event?.endTime ?? '');
  const [reminder, setReminder] = useState(event?.reminderMinutes != null ? String(event.reminderMinutes) : '');
  const [note, setNote] = useState(event?.note ?? '');
  const [errors, setErrors] = useState<string[]>([]);

  const submit = () => {
    const res = saveEvent({
      id: event?.id,
      title,
      category,
      date,
      endDate: endDate || null,
      allDay,
      time: allDay ? null : time || null,
      endTime: allDay ? null : endTime || null,
      reminderMinutes: reminder === '' ? null : Number(reminder),
      note: note.trim(),
    });
    if (!res.ok) return setErrors(res.errors);
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={event ? 'Termin bearbeiten' : 'Termin eintragen'}
      footer={
        <>
          {event && (
            <Button
              variant="ghost"
              icon={Trash2}
              className="mr-auto text-bad hover:text-bad"
              onClick={() => {
                deleteEvent(event.id);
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
        <Field label="Titel" htmlFor="ev-title">
          <Input id="ev-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} />
        </Field>
        <Field label="Art" htmlFor="ev-cat" hint={category === 'unterrichtsfrei' ? 'An unterrichtsfreien Tagen zeigt der Stundenplan keinen laufenden Unterricht.' : undefined}>
          <Select id="ev-cat" value={category} onChange={(e) => setCategory(e.target.value as EventCategory)}>
            {(Object.keys(EVENT_CATEGORY_LABEL) as EventCategory[]).map((c) => (
              <option key={c} value={c}>
                {EVENT_CATEGORY_LABEL[c]}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Datum" htmlFor="ev-date">
            <Input id="ev-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Bis (mehrtägig)" htmlFor="ev-end" optional>
            <Input id="ev-end" type="date" value={endDate ?? ''} min={date} onChange={(e) => setEndDate(e.target.value)} />
          </Field>
        </div>
        <Switch checked={allDay} onChange={setAllDay} label="Ganztägig" />
        {!allDay && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Beginn" htmlFor="ev-time" optional>
              <Input id="ev-time" type="time" value={time ?? ''} onChange={(e) => setTime(e.target.value)} />
            </Field>
            <Field label="Ende" htmlFor="ev-endtime" optional>
              <Input id="ev-endtime" type="time" value={endTime ?? ''} onChange={(e) => setEndTime(e.target.value)} />
            </Field>
          </div>
        )}
        <Field label="Erinnerung" htmlFor="ev-rem" hint="Lokale Erinnerungen erscheinen, solange School Hub geöffnet ist (Einstellungen → Erinnerungen).">
          <Select id="ev-rem" value={reminder} onChange={(e) => setReminder(e.target.value)}>
            <option value="">Keine</option>
            <option value="0">Zum Beginn</option>
            <option value="15">15 Minuten vorher</option>
            <option value="60">1 Stunde vorher</option>
            <option value="1440">1 Tag vorher</option>
          </Select>
        </Field>
        <Field label="Notiz" htmlFor="ev-note" optional>
          <Textarea id="ev-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        </Field>
        <ErrorList errors={errors} />
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Fächer
// ---------------------------------------------------------------------------

export function SubjectFormDialog({ subject, onClose }: { subject?: Subject; onClose: () => void }) {
  const settings = useStore((s) => s.data.settings);
  const [name, setName] = useState(subject?.name ?? '');
  const [short, setShort] = useState(subject?.short ?? '');
  const [color, setColor] = useState(subject?.color ?? SUBJECT_COLORS[(Math.random() * SUBJECT_COLORS.length) | 0]);
  const [icon, setIcon] = useState(subject?.icon ?? 'book');
  const [graded, setGraded] = useState(subject?.graded ?? true);
  const [enrolled, setEnrolled] = useState(subject?.enrolled ?? true);
  const [weight, setWeight] = useState(String(subject?.weight ?? 1).replace('.', ','));
  const [target, setTarget] = useState(subject?.target != null ? String(subject.target).replace('.', ',') : '');
  const [custom, setCustom] = useState<Partial<Record<AssessmentType, string>>>(() =>
    Object.fromEntries(Object.entries(subject?.typeWeights ?? {}).map(([k, v]) => [k, String(v).replace('.', ',')])),
  );
  const [errors, setErrors] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const usage = subject ? subjectUsage(subject.id) : null;

  const submit = () => {
    const tw: Partial<Record<AssessmentType, number>> = {};
    for (const [k, v] of Object.entries(custom)) {
      if (v && v.trim()) {
        const n = Number(v.replace(',', '.'));
        if (!Number.isFinite(n) || n < 0) return setErrors([`Ungültige Gewichtung für ${ASSESSMENT_TYPES.find((t) => t.id === k)?.label}.`]);
        tw[k as AssessmentType] = n;
      }
    }
    const res = saveSubject({
      id: subject?.id,
      name,
      short,
      color,
      icon,
      graded,
      enrolled,
      weight: numOrNull(weight) ?? 1,
      target: numOrNull(target),
      typeWeights: Object.keys(tw).length ? tw : undefined,
    });
    if (!res.ok) return setErrors(res.errors);
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={subject ? 'Fach bearbeiten' : 'Fach hinzufügen'}
      size="lg"
      footer={
        <>
          {subject && (
            <div className="mr-auto flex gap-1">
              <Button
                variant="ghost"
                icon={subject.archived ? ArchiveRestore : Archive}
                onClick={() => {
                  setSubjectArchived(subject.id, !subject.archived);
                  onClose();
                }}
              >
                {subject.archived ? 'Wiederherstellen' : 'Archivieren'}
              </Button>
              <Button variant="ghost" icon={Trash2} className="text-bad hover:text-bad" onClick={() => setConfirmDelete(true)}>
                Löschen
              </Button>
            </div>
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
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_8rem]">
          <Field label="Name" htmlFor="s-name">
            <Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          </Field>
          <Field label="Kürzel" htmlFor="s-short">
            <Input id="s-short" value={short} onChange={(e) => setShort(e.target.value)} maxLength={5} placeholder={name.slice(0, 3)} />
          </Field>
        </div>
        <Field label="Farbe">
          <div className="flex flex-wrap items-center gap-2">
            {SUBJECT_COLORS.map((c) => (
              <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Farbe ${c}`} aria-pressed={color === c} className={cn('size-8 rounded-full ring-offset-2 ring-offset-[var(--c-surface)] transition-transform hover:scale-110', color === c && 'ring-2 ring-[var(--c-ink)]')} style={{ background: c }} />
            ))}
            <label className="relative inline-flex size-8 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-line-strong text-[11px] text-ink-3" title="Eigene Farbe">
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Eigene Farbe wählen" />+
            </label>
          </div>
        </Field>
        <Field label="Symbol">
          <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-10">
            {SUBJECT_ICON_KEYS.map((k) => (
              <button key={k} type="button" onClick={() => setIcon(k)} aria-label={`Symbol ${k}`} aria-pressed={icon === k} className={cn('flex aspect-square items-center justify-center rounded-xl border transition-colors', icon === k ? 'border-transparent' : 'border-line hover:border-line-strong')} style={icon === k ? { background: `color-mix(in oklab, ${color} 18%, transparent)`, color } : undefined}>
                <Icon name={k} className="size-[18px]" />
              </button>
            ))}
          </div>
        </Field>
        <div className="grid gap-2 rounded-2xl border border-line px-4 py-3">
          <Switch checked={graded} onChange={setGraded} label="Wird benotet" description="Unbenotete Bereiche (z. B. ILZ) erscheinen nur im Stundenplan." />
          <Switch checked={enrolled} onChange={setEnrolled} label="Von mir belegt" description="Nur belegte Fächer fließen in den Gesamtdurchschnitt ein." />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Gewicht im Gesamtdurchschnitt" htmlFor="s-weight" hint="Standard 1 – alle Fächer zählen gleich.">
            <Input id="s-weight" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
          </Field>
          <Field label="Persönliches Notenziel" htmlFor="s-target" optional>
            <Input id="s-target" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="z. B. 2,0" />
          </Field>
        </div>
        <details className="rounded-2xl border border-line px-4 py-3">
          <summary className="cursor-pointer text-[14px] font-semibold">Eigene Gewichtungen für dieses Fach</summary>
          <p className="mt-2 text-[13px] text-ink-3">Leer = globale Gewichtung aus den Einstellungen ({ASSESSMENT_TYPES.map((t) => `${t.short} ${String(settings.grading.typeWeights[t.id]).replace('.', ',')}`).join(', ')}).</p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {ASSESSMENT_TYPES.map((t) => (
              <Field key={t.id} label={t.label} htmlFor={`tw-${t.id}`}>
                <Input id={`tw-${t.id}`} inputMode="decimal" value={custom[t.id] ?? ''} onChange={(e) => setCustom((c) => ({ ...c, [t.id]: e.target.value }))} placeholder={String(settings.grading.typeWeights[t.id]).replace('.', ',')} />
              </Field>
            ))}
          </div>
        </details>
        <ErrorList errors={errors} />
      </div>
      {subject && usage && (
        <ConfirmDialog
          open={confirmDelete}
          onClose={() => setConfirmDelete(false)}
          title={`„${subject.name}“ löschen?`}
          danger
          confirmLabel="Endgültig löschen"
          requireText={usage.grades + usage.exams + usage.homework > 0 ? 'LÖSCHEN' : undefined}
          onConfirm={() => {
            deleteSubject(subject.id);
            onClose();
          }}
        >
          <p>
            Dabei werden {usage.grades} Note(n), {usage.exams} Prüfung(en) und {usage.homework} Hausaufgabe(n) dieses Fachs entfernt. {usage.lessons} Stunde(n) im Stundenplan bleiben ohne Fachzuordnung erhalten.
          </p>
          <p>Tipp: Mit „Archivieren“ bleibt alles erhalten, das Fach wird nur ausgeblendet.</p>
        </ConfirmDialog>
      )}
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Ziele
// ---------------------------------------------------------------------------

const GOAL_TEMPLATES: { label: string; draft: Partial<GoalDraft> }[] = [
  { label: 'Gesamtdurchschnitt 2,0', draft: { kind: 'overall_average', target: 2, title: 'Gesamtdurchschnitt von 2,0 erreichen', scope: 'term' } },
  { label: 'Mathematik auf 1,5', draft: { kind: 'subject_average', subjectId: 'ma', target: 1.5, title: 'Mathematik auf 1,5 verbessern', scope: 'term' } },
  { label: '30 Tage ohne gelbe Karte', draft: { kind: 'no_cards', target: 30, title: '30 Tage ohne gelbe Karte' } },
  { label: 'Hausaufgaben der Woche', draft: { kind: 'homework_week', title: 'Alle Hausaufgaben dieser Woche erledigen' } },
  { label: 'Vorbereitet auf die nächste KA', draft: { kind: 'exam_prepared', title: 'Für die nächste Klassenarbeit vollständig vorbereitet sein' } },
  { label: 'Fünf gute Noten in Serie', draft: { kind: 'good_streak', target: 5, title: 'Fünf gute Noten hintereinander' } },
];

export function GoalFormDialog({ goal, defaults, onClose }: { goal?: Goal; defaults?: Partial<GoalDraft>; onClose: () => void }) {
  const data = useStore((s) => s.data);
  const d = useDerived();
  const [kind, setKind] = useState<GoalKind>(goal?.kind ?? defaults?.kind ?? 'overall_average');
  const [title, setTitle] = useState(goal?.title ?? defaults?.title ?? '');
  const [target, setTarget] = useState(goal?.target != null ? String(goal.target).replace('.', ',') : defaults?.target != null ? String(defaults.target).replace('.', ',') : '');
  const [subjectId, setSubjectId] = useState(goal?.subjectId ?? defaults?.subjectId ?? '');
  const [scope, setScope] = useState<'term' | 'year' | 'all'>(goal?.scope ?? defaults?.scope ?? 'term');
  const [examId, setExamId] = useState(goal?.examId ?? '');
  const [deadline, setDeadline] = useState(goal?.deadline ?? '');
  const [customProgress, setCustomProgress] = useState(goal?.customProgress ?? 0);
  const [errors, setErrors] = useState<string[]>([]);
  const subjects = data.subjects.filter((s) => s.graded && !s.archived && s.enrolled);
  const exams = data.exams.filter((e) => e.date >= d.today).sort((a, b) => a.date.localeCompare(b.date));

  const apply = (t: Partial<GoalDraft>) => {
    if (t.kind) setKind(t.kind);
    setTitle(t.title ?? '');
    setTarget(t.target != null ? String(t.target).replace('.', ',') : '');
    if (t.subjectId) setSubjectId(subjects.some((s) => s.id === t.subjectId) ? t.subjectId : subjects[0]?.id ?? '');
    if (t.scope) setScope(t.scope);
  };

  const submit = () => {
    const res = saveGoal({
      id: goal?.id,
      kind,
      title,
      target: numOrNull(target),
      subjectId: kind === 'subject_average' ? subjectId : null,
      scope: kind === 'overall_average' || kind === 'subject_average' ? scope : undefined,
      examId: kind === 'exam_prepared' ? examId || null : null,
      deadline: deadline || null,
      customProgress: kind === 'custom' ? customProgress : null,
      customDone: goal?.customDone ?? false,
    });
    if (!res.ok) return setErrors(res.errors);
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={goal ? 'Ziel bearbeiten' : 'Neues Ziel'}
      size="lg"
      footer={
        <>
          {goal && (
            <Button
              variant="ghost"
              icon={Trash2}
              className="mr-auto text-bad hover:text-bad"
              onClick={() => {
                deleteGoal(goal.id);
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
        {!goal && (
          <div className="flex flex-wrap gap-2">
            {GOAL_TEMPLATES.map((t) => (
              <Button key={t.label} size="sm" variant="secondary" onClick={() => apply(t.draft)}>
                {t.label}
              </Button>
            ))}
          </div>
        )}
        <Field label="Art des Ziels" htmlFor="goal-kind">
          <Select id="goal-kind" value={kind} onChange={(e) => setKind(e.target.value as GoalKind)}>
            {GOAL_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label} – {k.description}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Titel" htmlFor="goal-title">
          <Input id="goal-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {kind === 'subject_average' && (
            <Field label="Fach" htmlFor="goal-subject">
              <Select id="goal-subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                <option value="">Fach wählen …</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {(kind === 'overall_average' || kind === 'subject_average') && (
            <>
              <Field label="Zieldurchschnitt" htmlFor="goal-target" hint="Niedriger ist besser, z. B. 2,0.">
                <Input id="goal-target" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
              </Field>
              <Field label="Zeitraum" htmlFor="goal-scope">
                <Select id="goal-scope" value={scope} onChange={(e) => setScope(e.target.value as 'term' | 'year' | 'all')}>
                  <option value="term">Aktuelles Halbjahr</option>
                  <option value="year">Aktuelles Schuljahr</option>
                  <option value="all">Gesamter Zeitraum</option>
                </Select>
              </Field>
            </>
          )}
          {(kind === 'no_cards' || kind === 'good_streak') && (
            <Field label={kind === 'no_cards' ? 'Anzahl Tage' : 'Anzahl guter Noten'} htmlFor="goal-n">
              <Input id="goal-n" inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value.replace(/[^\d]/g, ''))} />
            </Field>
          )}
          {kind === 'exam_prepared' && (
            <Field label="Prüfung" htmlFor="goal-exam">
              <Select id="goal-exam" value={examId} onChange={(e) => setExamId(e.target.value)}>
                <option value="">Immer die nächste Klassenarbeit</option>
                {exams.map((e) => (
                  <option key={e.id} value={e.id}>
                    {formatDate(e.date)} – {e.title}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Frist" htmlFor="goal-deadline" optional>
            <Input id="goal-deadline" type="date" value={deadline ?? ''} onChange={(e) => setDeadline(e.target.value)} />
          </Field>
        </div>
        {kind === 'custom' && (
          <Field label={`Fortschritt: ${customProgress} %`} htmlFor="goal-progress">
            <input id="goal-progress" type="range" min={0} max={100} step={5} value={customProgress} onChange={(e) => setCustomProgress(Number(e.target.value))} className="w-full accent-[var(--c-accent)]" />
          </Field>
        )}
        <ErrorList errors={errors} />
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Stundenplan
// ---------------------------------------------------------------------------

export function LessonFormDialog({ lesson, defaults, onClose }: { lesson?: Lesson; defaults?: Partial<Lesson>; onClose: () => void }) {
  const data = useStore((s) => s.data);
  const [weekday, setWeekday] = useState(String(lesson?.weekday ?? defaults?.weekday ?? 1));
  const [periodId, setPeriodId] = useState(lesson?.periodId ?? defaults?.periodId ?? data.periods[0]?.id ?? '');
  const [subjectId, setSubjectId] = useState(lesson?.subjectId ?? '');
  const [title, setTitle] = useState(lesson?.title ?? '');
  const [teacher, setTeacher] = useState(lesson?.teacher ?? '');
  const [room, setRoom] = useState(lesson?.room ?? '');
  const [groupCat, setGroupCat] = useState<GroupCategory | ''>(lesson?.group?.category ?? '');
  const [groupOpt, setGroupOpt] = useState(lesson?.group?.option ?? '');
  const [note, setNote] = useState(lesson?.note ?? '');
  const [errors, setErrors] = useState<string[]>([]);
  const subjects = data.subjects.filter((s) => !s.archived).sort((a, b) => a.order - b.order);

  const submit = () => {
    const subj = data.subjects.find((s) => s.id === subjectId);
    const res = saveLesson({
      id: lesson?.id,
      weekday: Number(weekday),
      periodId,
      subjectId: subjectId || null,
      title: title.trim() || subj?.name || '',
      teacher,
      room,
      group: groupCat ? { category: groupCat, option: groupOpt.trim() || title.trim().toLowerCase().replace(/\s+/g, '-') } : null,
      note: note.trim(),
    });
    if (!res.ok) return setErrors(res.errors);
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={lesson ? 'Unterricht bearbeiten' : 'Unterricht hinzufügen'}
      footer={
        <>
          {lesson && (
            <Button
              variant="ghost"
              icon={Trash2}
              className="mr-auto text-bad hover:text-bad"
              onClick={() => {
                deleteLesson(lesson.id);
                onClose();
              }}
            >
              Entfernen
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
          <Field label="Wochentag" htmlFor="ls-wd">
            <Select id="ls-wd" value={weekday} onChange={(e) => setWeekday(e.target.value)}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {weekdayName(n)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Block" htmlFor="ls-p">
            <Select id="ls-p" value={periodId} onChange={(e) => setPeriodId(e.target.value)}>
              {sortedPeriods(data.periods).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                  {p.start ? ` (${p.start}–${p.end})` : ' (Zeit unbekannt)'}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Fach / Bereich" htmlFor="ls-s">
            <Select id="ls-s" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              <option value="">Kein Fach zugeordnet</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Bezeichnung" htmlFor="ls-t" optional hint="z. B. „Spanisch 1“ oder „ILZ2“">
            <Input id="ls-t" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Lehrkraft (Kürzel)" htmlFor="ls-te">
            <Input id="ls-te" value={teacher} onChange={(e) => setTeacher(e.target.value)} />
          </Field>
          <Field label="Raum" htmlFor="ls-r">
            <Input id="ls-r" value={room} onChange={(e) => setRoom(e.target.value)} />
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-line p-4 sm:grid-cols-2">
          <Field label="Alternativgruppe" htmlFor="ls-g" hint="Gruppen im selben Block werden nur einmal gezählt.">
            <Select id="ls-g" value={groupCat} onChange={(e) => setGroupCat(e.target.value as GroupCategory | '')}>
              <option value="">Keine – Unterricht für alle</option>
              {(Object.keys(GROUP_CATEGORY_LABEL) as GroupCategory[]).map((g) => (
                <option key={g} value={g}>
                  {GROUP_CATEGORY_LABEL[g]}
                </option>
              ))}
            </Select>
          </Field>
          {groupCat && (
            <Field label="Gruppenkennung" htmlFor="ls-go" hint="Gleiche Kennung = gleiche Gruppe an mehreren Tagen.">
              <Input id="ls-go" value={groupOpt} onChange={(e) => setGroupOpt(e.target.value)} placeholder="z. B. spa1" />
            </Field>
          )}
        </div>
        <Field label="Notiz" htmlFor="ls-n" optional>
          <Input id="ls-n" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <ErrorList errors={errors} />
      </div>
    </Dialog>
  );
}

export function LessonChangeDialog({ change, defaults, onClose }: { change?: LessonChange; defaults?: Partial<LessonChange>; onClose: () => void }) {
  const data = useStore((s) => s.data);
  const d = useDerived();
  const [date, setDate] = useState(change?.date ?? defaults?.date ?? d.today);
  const [periodId, setPeriodId] = useState(change?.periodId ?? defaults?.periodId ?? data.periods[1]?.id ?? '');
  const [lessonId, setLessonId] = useState(change?.lessonId ?? defaults?.lessonId ?? '');
  const [type, setType] = useState<LessonChangeType>(change?.type ?? defaults?.type ?? 'ausfall');
  const [teacher, setTeacher] = useState(change?.teacher ?? '');
  const [room, setRoom] = useState(change?.room ?? '');
  const [subjectId, setSubjectId] = useState(change?.subjectId ?? '');
  const [title, setTitle] = useState(change?.title ?? '');
  const [note, setNote] = useState(change?.note ?? '');
  const [errors, setErrors] = useState<string[]>([]);
  const wd = useMemo(() => {
    const dt = new Date(`${date}T12:00:00Z`).getUTCDay();
    return dt === 0 ? 7 : dt;
  }, [date]);
  const slotLessons = data.lessons.filter((l) => l.weekday === wd && l.periodId === periodId);

  const submit = () => {
    const res = saveLessonChange({ id: change?.id, date, periodId, lessonId: type === 'zusatz' ? null : lessonId || null, type, teacher: teacher.trim(), room: room.trim(), subjectId: subjectId || null, title: title.trim(), note: note.trim() });
    if (!res.ok) return setErrors(res.errors);
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={change ? 'Änderung bearbeiten' : 'Vertretung, Ausfall oder Raumänderung'}
      footer={
        <>
          {change && (
            <Button
              variant="ghost"
              icon={Trash2}
              className="mr-auto text-bad hover:text-bad"
              onClick={() => {
                deleteLessonChange(change.id);
                onClose();
              }}
            >
              Entfernen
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
        <Segmented label="Art der Änderung" value={type} onChange={setType} options={(Object.keys(LESSON_CHANGE_LABEL) as LessonChangeType[]).map((t) => ({ value: t, label: LESSON_CHANGE_LABEL[t] }))} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Datum" htmlFor="lc-date">
            <Input id="lc-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Block" htmlFor="lc-p">
            <Select id="lc-p" value={periodId} onChange={(e) => setPeriodId(e.target.value)}>
              {sortedPeriods(data.periods).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>
          {type !== 'zusatz' && (
            <Field label="Betroffene Stunde" htmlFor="lc-l" className="sm:col-span-2">
              <Select id="lc-l" value={lessonId} onChange={(e) => setLessonId(e.target.value)}>
                <option value="">Meine Stunde in diesem Block</option>
                {slotLessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title} ({l.teacher}, {l.room})
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {(type === 'vertretung' || type === 'zusatz') && (
            <>
              <Field label="Fach" htmlFor="lc-s" optional>
                <Select id="lc-s" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                  <option value="">Unverändert</option>
                  {data.subjects
                    .filter((s) => !s.archived)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </Select>
              </Field>
              <Field label="Lehrkraft" htmlFor="lc-t" optional>
                <Input id="lc-t" value={teacher} onChange={(e) => setTeacher(e.target.value)} />
              </Field>
            </>
          )}
          {type === 'zusatz' && (
            <Field label="Bezeichnung" htmlFor="lc-title" optional>
              <Input id="lc-title" value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
          )}
          {type !== 'ausfall' && (
            <Field label={type === 'raum' ? 'Neuer Raum' : 'Raum'} htmlFor="lc-r" optional={type !== 'raum'}>
              <Input id="lc-r" value={room} onChange={(e) => setRoom(e.target.value)} />
            </Field>
          )}
        </div>
        <Field label="Notiz" htmlFor="lc-n" optional>
          <Input id="lc-n" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <ErrorList errors={errors} />
      </div>
    </Dialog>
  );
}

export function PeriodFormDialog({ period, onClose }: { period?: Period; onClose: () => void }) {
  const [label, setLabel] = useState(period?.label ?? '');
  const [start, setStart] = useState(period?.start ?? '');
  const [end, setEnd] = useState(period?.end ?? '');
  const [units, setUnits] = useState(period?.units != null ? String(period.units) : '');
  const [note, setNote] = useState(period?.note ?? '');
  const [errors, setErrors] = useState<string[]>([]);
  const [confirm, setConfirm] = useState(false);
  const lessons = useStore((s) => s.data.lessons).filter((l) => l.periodId === period?.id).length;

  const submit = () => {
    const res = savePeriod({ id: period?.id, label, start: start || null, end: end || null, units: units ? Number(units) : null, note: note.trim() });
    if (!res.ok) return setErrors(res.errors);
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={period ? 'Unterrichtszeit bearbeiten' : 'Block hinzufügen'}
      description="Unbekannte Zeiten bitte leer lassen – sie werden nicht geschätzt."
      size="sm"
      footer={
        <>
          {period && (
            <Button variant="ghost" icon={Trash2} className="mr-auto text-bad hover:text-bad" onClick={() => setConfirm(true)}>
              Entfernen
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
        <Field label="Bezeichnung" htmlFor="pe-l">
          <Input id="pe-l" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="z. B. 5. Block" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Beginn" htmlFor="pe-s" optional>
            <Input id="pe-s" type="time" value={start ?? ''} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Ende" htmlFor="pe-e" optional>
            <Input id="pe-e" type="time" value={end ?? ''} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
        <Field label="Einheiten à 45 Minuten" htmlFor="pe-u" optional>
          <Input id="pe-u" inputMode="numeric" value={units} onChange={(e) => setUnits(e.target.value.replace(/[^\d]/g, ''))} />
        </Field>
        <Field label="Notiz" htmlFor="pe-n" optional>
          <Input id="pe-n" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <ErrorList errors={errors} />
      </div>
      {period && (
        <ConfirmDialog
          open={confirm}
          onClose={() => setConfirm(false)}
          title={`${period.label} entfernen?`}
          danger
          confirmLabel="Block entfernen"
          onConfirm={() => {
            deletePeriod(period.id);
            onClose();
          }}
        >
          {lessons ? `Dabei werden auch ${lessons} Unterrichtsstunde(n) in diesem Block entfernt.` : 'In diesem Block ist kein Unterricht eingetragen.'}
        </ConfirmDialog>
      )}
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Ferien
// ---------------------------------------------------------------------------

export function HolidayFormDialog({ holiday, onClose }: { holiday?: Holiday; onClose: () => void }) {
  const [type, setType] = useState<HolidayType>(holiday?.type ?? 'herbst');
  const [name, setName] = useState(holiday?.name ?? '');
  const [start, setStart] = useState(holiday?.start ?? '');
  const [end, setEnd] = useState(holiday?.end ?? '');
  const [schoolYear, setSchoolYear] = useState(holiday?.schoolYear ?? '');
  const [note, setNote] = useState(holiday?.note ?? '');
  const [errors, setErrors] = useState<string[]>([]);

  const submit = () => {
    const res = saveHoliday({ id: holiday?.id, type, name: name.trim() || HOLIDAY_TYPES.find((h) => h.id === type)?.label || '', start, end, schoolYear: schoolYear.trim(), note: note.trim() });
    if (!res.ok) return setErrors(res.errors);
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={holiday ? 'Ferien bearbeiten' : 'Ferien hinzufügen'}
      size="sm"
      footer={
        <>
          {holiday && (
            <Button
              variant="ghost"
              icon={Trash2}
              className="mr-auto text-bad hover:text-bad"
              onClick={() => {
                const r = deleteHoliday(holiday.id);
                if (r.ok) onClose();
                else setErrors(r.errors);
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
        <Field label="Art" htmlFor="ho-t" hint={type === 'sommer' || type === 'pfingsten' || type === 'frei' ? 'Nach diesen Ferien gibt es keine festgelegte Kartenentfernung.' : 'Nach diesen Ferien fragt die App, ob gelbe Karten entfernt wurden.'}>
          <Select id="ho-t" value={type} onChange={(e) => setType(e.target.value as HolidayType)}>
            {HOLIDAY_TYPES.map((h) => (
              <option key={h.id} value={h.id}>
                {h.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Name" htmlFor="ho-n">
          <Input id="ho-n" value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Herbstferien 2028" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Erster Ferientag" htmlFor="ho-s">
            <Input id="ho-s" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Letzter Ferientag" htmlFor="ho-e">
            <Input id="ho-e" type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
        <Field label="Schuljahr" htmlFor="ho-y" optional>
          <Input id="ho-y" value={schoolYear} onChange={(e) => setSchoolYear(e.target.value)} placeholder="z. B. 2028/29" />
        </Field>
        <Field label="Notiz" htmlFor="ho-no" optional>
          <Textarea id="ho-no" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        </Field>
        <ErrorList errors={errors} />
      </div>
    </Dialog>
  );
}
