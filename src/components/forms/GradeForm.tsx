import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { ASSESSMENT_TYPES } from '../../domain/constants';
import { formatAverage, isCountedSubject, nearestTerm, parseGradeInput, percentOf, simulateStats, termLabel, computeSubjectStats, overallAverage, formatNumber } from '../../domain/grades';
import type { AssessmentType, Grade } from '../../domain/types';
import { deleteGrade, saveGrade, type GradeDraft } from '../../data/actions';
import { useStore } from '../../data/store';
import { useDerived } from '../../lib/hooks';
import { Dialog } from '../ui/Dialog';
import { Button, Field, Input, Select, Textarea } from '../ui/primitives';
import { GradePicker } from './GradePicker';

const num = (v: string): number | null => {
  if (v.trim() === '') return null;
  const n = Number(v.replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
};

export function GradeFormDialog({ grade, defaults, onClose }: { grade?: Grade; defaults?: Partial<GradeDraft>; onClose: () => void }) {
  const data = useStore((s) => s.data);
  const d = useDerived();
  const settings = data.settings;
  const opts = { plusMinus: settings.grading.plusMinus, allowDecimals: settings.grading.allowDecimals };
  const [showAll, setShowAll] = useState(false);
  const subjects = data.subjects
    .filter((s) => s.graded && !s.archived && (showAll || s.enrolled || s.id === (grade?.subjectId ?? defaults?.subjectId)))
    .sort((a, b) => a.order - b.order);

  const [subjectId, setSubjectId] = useState(grade?.subjectId ?? defaults?.subjectId ?? subjects[0]?.id ?? '');
  const [raw, setRaw] = useState(grade?.raw ?? defaults?.raw ?? '');
  const [date, setDate] = useState(grade?.date ?? defaults?.date ?? d.today);
  const [type, setType] = useState<AssessmentType>(grade?.type ?? defaults?.type ?? 'test');
  const [title, setTitle] = useState(grade?.title ?? defaults?.title ?? '');
  const [topic, setTopic] = useState(grade?.topic ?? defaults?.topic ?? '');
  const [weight, setWeight] = useState(grade?.weight != null ? String(grade.weight).replace('.', ',') : '');
  const [points, setPoints] = useState(grade?.points != null ? String(grade.points).replace('.', ',') : '');
  const [maxPoints, setMaxPoints] = useState(grade?.maxPoints != null ? String(grade.maxPoints).replace('.', ',') : '');
  const [note, setNote] = useState(grade?.note ?? '');
  const autoTerm = nearestTerm(settings.terms, date);
  const [termId, setTermId] = useState<string>(grade?.termId ?? '');
  const [errors, setErrors] = useState<string[]>([]);
  const [gradeError, setGradeError] = useState<string | null>(null);

  const parsed = raw ? parseGradeInput(raw, opts) : null;
  const subject = data.subjects.find((s) => s.id === subjectId);
  const typeLabel = ASSESSMENT_TYPES.find((t) => t.id === type)?.label ?? '';
  const pct = percentOf(num(points), num(maxPoints));

  const preview = useMemo(() => {
    if (!parsed?.ok || !subject) return null;
    const effTerm = termId || autoTerm?.id || '';
    const base = data.grades.filter((g) => g.termId === effTerm && g.id !== grade?.id);
    const before = computeSubjectStats(data.subjects, base, settings.grading);
    const after = simulateStats(data.subjects, base, settings.grading, [{ subjectId, value: parsed.value, type, weight: num(weight) }]);
    const sb = before.find((s) => s.subject.id === subjectId)?.average ?? null;
    const sa = after.find((s) => s.subject.id === subjectId)?.average ?? null;
    return { sb, sa, ob: overallAverage(before, settings.grading), oa: overallAverage(after, settings.grading), counted: isCountedSubject(subject) };
  }, [parsed, subject, subjectId, type, weight, data.grades, data.subjects, settings.grading, termId, autoTerm, grade?.id]);

  const submit = () => {
    if (!parsed || !parsed.ok) {
      setGradeError(parsed && !parsed.ok ? parsed.error : 'Bitte eine Note auswählen.');
      return;
    }
    setGradeError(null);
    const w = num(weight);
    const p = num(points);
    const m = num(maxPoints);
    const errs: string[] = [];
    if (Number.isNaN(w)) errs.push('Die Gewichtung muss eine Zahl sein.');
    if (Number.isNaN(p) || Number.isNaN(m)) errs.push('Punkte müssen Zahlen sein.');
    if (errs.length) return setErrors(errs);
    const res = saveGrade({
      id: grade?.id,
      subjectId,
      value: parsed.value,
      raw: parsed.raw,
      date,
      title: title.trim() || typeLabel,
      topic: topic.trim(),
      type,
      weight: w,
      points: p,
      maxPoints: m,
      note: note.trim(),
      termId: termId || null,
      examId: grade?.examId ?? defaults?.examId ?? null,
    });
    if (!res.ok) return setErrors(res.errors);
    onClose();
  };

  const defaultWeight = subject?.typeWeights?.[type] ?? settings.grading.typeWeights[type] ?? 1;

  return (
    <Dialog
      open
      onClose={onClose}
      title={grade ? 'Note bearbeiten' : 'Note eintragen'}
      size="lg"
      footer={
        <>
          {grade && (
            <Button
              variant="ghost"
              icon={Trash2}
              className="mr-auto text-bad hover:text-bad"
              onClick={() => {
                deleteGrade(grade.id);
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
            {grade ? 'Änderungen speichern' : 'Note speichern'}
          </Button>
        </>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Fach" htmlFor="g-subject" hint={<button type="button" className="text-accent hover:underline" onClick={() => setShowAll((v) => !v)}>{showAll ? 'Nur belegte Fächer' : 'Alle Fächer anzeigen'}</button>}>
            <Select id="g-subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {!s.enrolled ? ' (nicht belegt)' : ''}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Art der Leistung" htmlFor="g-type">
            <Select id="g-type" value={type} onChange={(e) => setType(e.target.value as AssessmentType)}>
              {ASSESSMENT_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label="Note">
          <GradePicker value={raw} onChange={setRaw} options={opts} error={gradeError} />
        </Field>

        {preview && (
          <div className="rounded-2xl bg-sunken px-4 py-3 text-[13.5px] text-ink-2" aria-live="polite">
            {preview.counted ? (
              <>
                {subject?.name}: <strong className="text-ink tnum">{formatAverage(preview.sb)}</strong> → <strong className="text-ink tnum">{formatAverage(preview.sa)}</strong>
                <span className="mx-2 text-ink-3">|</span>
                Gesamt: <strong className="text-ink tnum">{formatAverage(preview.ob)}</strong> → <strong className="text-ink tnum">{formatAverage(preview.oa)}</strong>
              </>
            ) : (
              <>Dieses Fach ist nicht belegt und fließt nicht in den Gesamtdurchschnitt ein.</>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Datum" htmlFor="g-date">
            <Input id="g-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field label="Titel" htmlFor="g-title" optional>
            <Input id="g-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={typeLabel} maxLength={120} />
          </Field>
          <Field label="Thema" htmlFor="g-topic" optional>
            <Input id="g-topic" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="z. B. Lineare Funktionen" maxLength={160} />
          </Field>
          <Field label="Gewichtung" htmlFor="g-weight" optional hint={`Leer lassen für Standard (${formatNumber(defaultWeight, defaultWeight % 1 ? 2 : 0)}×). 0 = zählt nicht.`}>
            <Input id="g-weight" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder={`Standard (${String(defaultWeight).replace('.', ',')}×)`} />
          </Field>
          <Field label="Erreichte Punkte" htmlFor="g-points" optional hint={pct != null && Number.isFinite(pct) ? `${formatNumber(pct, 1)} % erreicht` : undefined}>
            <Input id="g-points" inputMode="decimal" value={points} onChange={(e) => setPoints(e.target.value)} />
          </Field>
          <Field label="Maximal erreichbare Punkte" htmlFor="g-max" optional>
            <Input id="g-max" inputMode="decimal" value={maxPoints} onChange={(e) => setMaxPoints(e.target.value)} />
          </Field>
          <Field label="Schulhalbjahr" htmlFor="g-term" hint={!termId && autoTerm ? `Automatisch: ${termLabel(autoTerm)}` : undefined}>
            <Select id="g-term" value={termId} onChange={(e) => setTermId(e.target.value)}>
              <option value="">Automatisch nach Datum</option>
              {settings.terms.map((t) => (
                <option key={t.id} value={t.id}>
                  {termLabel(t)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Persönliche Bemerkung" htmlFor="g-note" optional>
          <Textarea id="g-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={1000} />
        </Field>
        {errors.length > 0 && (
          <ul className="space-y-1 rounded-xl bg-[color-mix(in_oklab,var(--c-bad)_10%,transparent)] px-4 py-3 text-[13px] font-medium text-bad" role="alert">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Dialog>
  );
}

export function ErrorList({ errors }: { errors: string[] }) {
  if (!errors.length) return null;
  return (
    <ul className="space-y-1 rounded-xl bg-[color-mix(in_oklab,var(--c-bad)_10%,transparent)] px-4 py-3 text-[13px] font-medium text-bad" role="alert">
      {errors.map((e) => (
        <li key={e}>{e}</li>
      ))}
    </ul>
  );
}
