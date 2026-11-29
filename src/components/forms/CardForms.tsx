import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { CARD_CATEGORIES, MEASURES } from '../../domain/constants';
import { activeAt, cardStatus, computeCardTimeline } from '../../domain/cards';
import { formatDate, nowIso, zonedParts } from '../../domain/dates';
import { firstSchoolDayAfter } from '../../domain/calendar';
import type { CardCategory, YellowCard } from '../../domain/types';
import { deleteCard, recordRemoval, saveCard } from '../../data/actions';
import { useStore } from '../../data/store';
import { useDerived } from '../../lib/hooks';
import { Dialog } from '../ui/Dialog';
import { Button, Field, Input, Segmented, Select, Textarea } from '../ui/primitives';
import { ErrorList } from './GradeForm';

export function CardFormDialog({ card, onClose }: { card?: YellowCard; onClose: () => void }) {
  const data = useStore((s) => s.data);
  const d = useDerived();
  const now = zonedParts();
  const [date, setDate] = useState(card?.date ?? d.today);
  const [time, setTime] = useState(card?.time ?? `${String(now.hour).padStart(2, '0')}:${String(now.minute).padStart(2, '0')}`);
  const [reason, setReason] = useState(card?.reason ?? '');
  const [category, setCategory] = useState<CardCategory>(card?.category ?? 'stoerung');
  const [subjectId, setSubjectId] = useState(card?.subjectId ?? '');
  const [teacher, setTeacher] = useState(card?.teacher ?? '');
  const [description, setDescription] = useState(card?.description ?? '');
  const [note, setNote] = useState(card?.note ?? '');
  const [errors, setErrors] = useState<string[]>([]);

  const teachers = useMemo(() => [...new Set(data.lessons.flatMap((l) => l.teacher.split(',').map((t) => t.trim())).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de')), [data.lessons]);
  const subjects = data.subjects.filter((s) => !s.archived).sort((a, b) => a.order - b.order);

  const preview = useMemo(() => {
    if (card) return null;
    const fake: YellowCard = { id: 'preview', date, time, reason, category, termId: '', createdAt: nowIso(), updatedAt: '' };
    const t = computeCardTimeline([...data.cards, fake], data.cardRemovals);
    return cardStatus(t.active);
  }, [card, date, time, reason, category, data.cards, data.cardRemovals]);

  const submit = () => {
    const res = saveCard({ id: card?.id, date, time: time || null, reason, category, subjectId: subjectId || null, teacher: teacher.trim(), description: description.trim(), note: note.trim() });
    if (!res.ok) return setErrors(res.errors);
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={card ? 'Gelbe Karte bearbeiten' : 'Gelbe Karte eintragen'}
      description="Die Kategorien dienen nur deiner persönlichen Dokumentation."
      size="lg"
      footer={
        <>
          {card && (
            <Button
              variant="ghost"
              icon={Trash2}
              className="mr-auto text-bad hover:text-bad"
              onClick={() => {
                deleteCard(card.id);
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
            {card ? 'Änderungen speichern' : 'Karte speichern'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Datum" htmlFor="c-date">
            <Input id="c-date" type="date" value={date} max={d.today} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Uhrzeit" htmlFor="c-time" optional>
            <Input id="c-time" type="time" value={time ?? ''} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>
        <Field label="Grund des Regelverstoßes" htmlFor="c-reason">
          <Input id="c-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Was ist passiert?" maxLength={160} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Kategorie" htmlFor="c-cat">
            <Select id="c-cat" value={category} onChange={(e) => setCategory(e.target.value as CardCategory)}>
              {CARD_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Unterrichtsfach" htmlFor="c-subject" optional>
            <Select id="c-subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              <option value="">Kein Fach / Pause</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Lehrkraft" htmlFor="c-teacher" optional>
            <Input id="c-teacher" list="teacher-codes" value={teacher} onChange={(e) => setTeacher(e.target.value)} placeholder="Kürzel, z. B. HER" />
            <datalist id="teacher-codes">
              {teachers.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </Field>
        </div>
        <Field label="Beschreibung" htmlFor="c-desc" optional>
          <Textarea id="c-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
        </Field>
        <Field label="Persönliche Notiz" htmlFor="c-note" optional>
          <Textarea id="c-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        </Field>
        {preview && (
          <p className="rounded-2xl bg-sunken px-4 py-3 text-[13.5px] text-ink-2" aria-live="polite">
            Danach {preview.active === 1 ? 'ist' : 'sind'} <strong className="text-ink">{preview.active}</strong> {preview.active === 1 ? 'Karte' : 'Karten'} aktiv.
            {preview.currentLevel && preview.active === preview.currentLevel ? ` Damit wird Stufe ${preview.currentLevel} erreicht: ${MEASURES[preview.currentLevel].title}.` : preview.toNext != null ? ` Bis zur nächsten Maßnahmenstufe: ${preview.toNext}.` : ''}
          </p>
        )}
        <ErrorList errors={errors} />
      </div>
    </Dialog>
  );
}

export function RemovalDialog({ holidayId, onClose }: { holidayId: string; onClose: () => void }) {
  const data = useStore((s) => s.data);
  const d = useDerived();
  const holiday = data.holidays.find((h) => h.id === holidayId);
  const [count, setCount] = useState<'0' | '1' | '2'>('1');
  const [date, setDate] = useState(() => (holiday ? firstSchoolDayAfter(holiday.end, data.holidays, data.events) : d.today));
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  if (!holiday) return null;
  const before = activeAt(d.timeline, holiday.end);
  const after = Math.max(0, before - Number(count));

  const submit = () => {
    const res = recordRemoval(holiday.id, Number(count) as 0 | 1 | 2, date, note.trim());
    if (!res.ok) return setErrors(res.errors);
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Nach den ${holiday.name}`}
      description="Nach diesen Ferien können ein bis zwei gelbe Karten gelöscht werden. Wie viele wurden bei dir entfernt?"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Später
          </Button>
          <Button variant="primary" onClick={submit}>
            Entscheidung speichern
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <Segmented
          label="Entfernte Karten"
          value={count}
          onChange={setCount}
          className="w-full"
          options={[
            { value: '0', label: 'Keine' },
            { value: '1', label: 'Eine Karte' },
            { value: '2', label: 'Zwei Karten' },
          ]}
        />
        <div className="flex items-center justify-around rounded-2xl bg-sunken py-4 text-center">
          <div>
            <div className="text-[12.5px] text-ink-3">Vor den Ferien</div>
            <div className="text-[26px] font-semibold tnum">{before}</div>
          </div>
          <div className="text-ink-3" aria-hidden>
            →
          </div>
          <div>
            <div className="text-[12.5px] text-ink-3">Neuer aktiver Stand</div>
            <div className="text-[26px] font-semibold tnum">{after}</div>
          </div>
        </div>
        {Number(count) > before && <p className="text-[13px] text-ink-3">Es werden höchstens {before} Karte(n) entfernt – der Kartenstand wird nie negativ.</p>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Datum der Entfernung" htmlFor="r-date" hint={`Letzter Ferientag: ${formatDate(holiday.end)}`}>
            <Input id="r-date" type="date" value={date} min={holiday.end} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Notiz" htmlFor="r-note" optional>
            <Input id="r-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="z. B. von der Klassenleitung bestätigt" />
          </Field>
        </div>
        <p className="text-[12.5px] text-ink-3">Entfernte Karten bleiben in der Historie gespeichert. Die Entscheidung lässt sich später rückgängig machen.</p>
        <ErrorList errors={errors} />
      </div>
    </Dialog>
  );
}
