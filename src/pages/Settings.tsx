import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowDown, ArrowUp, Bell, CalendarPlus, Database, Download, FlaskConical, Monitor, Moon, Pencil, Plus, ShieldCheck, Sun, Trash2, Upload } from 'lucide-react';
import { ACCENTS, ASSESSMENT_TYPES, HOLIDAY_LABEL } from '../domain/constants';
import { addDays, formatDate, isoTimestampToDate, nowIso } from '../domain/dates';
import { formatAverage, termLabel, validateTerms } from '../domain/grades';
import { validateImport, type ImportResult } from '../domain/importExport';
import { breaks, groupOptions, sortedPeriods } from '../domain/timetable';
import type { AccentKey, Settings, Term } from '../domain/types';
import { useStore, exitDemoAndDelete } from '../data/store';
import { moveSubject, saveSubject, setElective, setLanguage, setSupport, updateSettings } from '../data/actions';
import { toast } from '../data/toasts';
import { useDerived, useDocumentTitle } from '../lib/hooks';
import { cn } from '../lib/cn';
import { exportBackup, exportCardsCsv, exportGradesCsv, readFileAsText, resizeImage } from '../lib/files';
import { openDialog } from '../components/forms/dialogs';
import { PageHeader } from '../components/layout/AppShell';
import { Avatar } from '../components/layout/Brand';
import { Badge, Button, Card, Checkbox, Field, IconButton, Input, Segmented, Select, Switch } from '../components/ui/primitives';
import { ConfirmDialog, Dialog } from '../components/ui/Dialog';
import { SubjectIcon } from '../components/ui/bits';

const SECTIONS = [
  ['profil', 'Profil'],
  ['schuljahr', 'Schuljahr & Halbjahre'],
  ['kurse', 'Kurse & Gruppen'],
  ['faecher', 'Fächer'],
  ['noten', 'Noten & Gewichtung'],
  ['design', 'Design'],
  ['erinnerungen', 'Erinnerungen'],
  ['ferien', 'Ferien & freie Tage'],
  ['zeiten', 'Unterrichtszeiten'],
  ['daten', 'Daten & Sicherung'],
  ['info', 'Über School Hub'],
] as const;

const patch = (fn: (s: Settings) => Settings, toastText: string | false = false) => updateSettings(fn, 'Einstellungen geändert', toastText);

function Section({ id, title, description, children }: { id: string; title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <Card id={id} title={title} description={description} className="scroll-mt-24">
      {children}
    </Card>
  );
}

function BlurInput({ value, onCommit, ...rest }: { value: string; onCommit: (v: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return <Input value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onCommit(v)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} {...rest} />;
}

function Profile() {
  const s = useStore((st) => st.data.settings);
  const fileRef = useRef<HTMLInputElement>(null);
  const [emoji, setEmoji] = useState(s.profile.avatar.kind === 'emoji' ? s.profile.avatar.value : '');
  return (
    <Section id="profil" title="Profil">
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex flex-col items-center gap-2">
          <Avatar profile={s.profile} size={72} />
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => fileRef.current?.click()}>
              Bild
            </Button>
            {s.profile.avatar.kind !== 'initials' && (
              <Button size="sm" variant="ghost" onClick={() => patch((x) => ({ ...x, profile: { ...x.profile, avatar: { kind: 'initials', value: '' } } }))}>
                Initialen
              </Button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const url = await resizeImage(f);
                patch((x) => ({ ...x, profile: { ...x.profile, avatar: { kind: 'image', value: url } } }), 'Profilbild gespeichert');
              } catch (err) {
                toast({ tone: 'error', title: 'Bild konnte nicht gelesen werden' });
                console.error(err);
              }
              e.target.value = '';
            }}
          />
        </div>
        <div className="grid grid-cols-1 min-w-0 flex-1 gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="p-name">
            <BlurInput id="p-name" value={s.profile.name} onCommit={(v) => patch((x) => ({ ...x, profile: { ...x.profile, name: v.trim() } }), 'Name gespeichert')} autoComplete="given-name" />
          </Field>
          <Field label="Klasse" htmlFor="p-class">
            <BlurInput id="p-class" value={s.profile.className} onCommit={(v) => patch((x) => ({ ...x, profile: { ...x.profile, className: v.trim() } }), 'Klasse gespeichert')} placeholder="z. B. 8b" />
          </Field>
          <Field label="Schule" htmlFor="p-school" className="sm:col-span-2">
            <BlurInput id="p-school" value={s.profile.school} onCommit={(v) => patch((x) => ({ ...x, profile: { ...x.profile, school: v.trim() } }), 'Schule gespeichert')} />
          </Field>
          <Field label="Avatar als Emoji" htmlFor="p-emoji" optional>
            <div className="flex gap-2">
              <Input id="p-emoji" value={emoji} maxLength={4} onChange={(e) => setEmoji(e.target.value)} placeholder="z. B. 🦊" className="w-24" />
              <Button variant="secondary" disabled={!emoji.trim()} onClick={() => patch((x) => ({ ...x, profile: { ...x.profile, avatar: { kind: 'emoji', value: emoji.trim() } } }), 'Avatar gespeichert')}>
                Übernehmen
              </Button>
            </div>
          </Field>
        </div>
      </div>
    </Section>
  );
}

function Terms() {
  const s = useStore((st) => st.data.settings);
  const d = useDerived();
  const [terms, setTerms] = useState<Term[]>(s.terms);
  useEffect(() => setTerms(s.terms), [s.terms]);
  const errors = validateTerms(terms);
  const dirty = JSON.stringify(terms) !== JSON.stringify(s.terms);
  const addYear = () => {
    const last = [...terms].sort((a, b) => b.end.localeCompare(a.end))[0];
    const startYear = last ? Number(last.schoolYear.slice(0, 4)) + 1 : new Date().getFullYear();
    const label = `${startYear}/${String((startYear + 1) % 100).padStart(2, '0')}`;
    const start = last ? addDays(last.end, 1) : `${startYear}-08-01`;
    setTerms([
      ...terms,
      { id: `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}-1`, schoolYear: label, half: 1, start, end: `${startYear + 1}-01-31` },
      { id: `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}-2`, schoolYear: label, half: 2, start: `${startYear + 1}-02-01`, end: `${startYear + 1}-07-31` },
    ]);
  };
  return (
    <Section
      id="schuljahr"
      title="Schuljahr & Halbjahre"
      description="Die Halbjahresgrenzen bestimmen Halbjahresdurchschnitte und wann es neue Joker gibt. Voreinstellung: Wechsel zu Beginn der Winterferien – bitte an deine Schule anpassen."
    >
      <Field label="Aktuelles Halbjahr" htmlFor="term-override" hint={d.currentTerm ? `Aktuell: ${termLabel(d.currentTerm)}` : undefined}>
        <Select id="term-override" value={s.termOverride ?? ''} onChange={(e) => patch((x) => ({ ...x, termOverride: e.target.value || null }), 'Halbjahr gespeichert')}>
          <option value="">Automatisch nach Datum</option>
          {s.terms.map((t) => (
            <option key={t.id} value={t.id}>
              {termLabel(t)}
            </option>
          ))}
        </Select>
      </Field>
      <div className="mt-4 space-y-2">
        {[...terms]
          .sort((a, b) => a.start.localeCompare(b.start))
          .map((t) => (
            <div key={t.id} className="grid grid-cols-1 items-end gap-2 rounded-2xl border border-line p-3 sm:grid-cols-[1fr_10rem_10rem_auto]">
              <div className="text-[14px] font-semibold">{termLabel(t)}</div>
              <Field label="Beginn" htmlFor={`t-s-${t.id}`}>
                <Input id={`t-s-${t.id}`} type="date" value={t.start} onChange={(e) => setTerms(terms.map((x) => (x.id === t.id ? { ...x, start: e.target.value } : x)))} />
              </Field>
              <Field label="Ende" htmlFor={`t-e-${t.id}`}>
                <Input id={`t-e-${t.id}`} type="date" value={t.end} onChange={(e) => setTerms(terms.map((x) => (x.id === t.id ? { ...x, end: e.target.value } : x)))} />
              </Field>
              <IconButton icon={Trash2} label={`${termLabel(t)} entfernen`} onClick={() => setTerms(terms.filter((x) => x.id !== t.id))} />
            </div>
          ))}
      </div>
      {errors.length > 0 && (
        <ul className="mt-3 space-y-1 text-[13px] font-medium text-bad">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="ghost" icon={Plus} onClick={addYear}>
          Schuljahr hinzufügen
        </Button>
        {dirty && (
          <>
            <Button variant="ghost" onClick={() => setTerms(s.terms)}>
              Verwerfen
            </Button>
            <Button variant="primary" disabled={errors.length > 0} onClick={() => patch((x) => ({ ...x, terms, termOverride: terms.some((t) => t.id === x.termOverride) ? x.termOverride : null }), 'Halbjahre gespeichert')}>
              Halbjahre speichern
            </Button>
          </>
        )}
      </div>
    </Section>
  );
}

function Groups() {
  const data = useStore((st) => st.data);
  const s = data.settings;
  const langs = groupOptions(data.lessons, 'language');
  const electives = groupOptions(data.lessons, 'elective');
  const support = groupOptions(data.lessons, 'support');
  return (
    <Section id="kurse" title="Kurse & Gruppen" description="Bestimmt deinen persönlichen Stundenplan und welche Fächer in den Durchschnitt einfließen.">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <fieldset>
          <legend className="mb-2 text-[13px] font-semibold text-ink-2">Fremdsprache</legend>
          <div className="space-y-1.5">
            {langs.map((o) => (
              <label key={o.option} className={cn('flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2', s.groups.language === o.option ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-strong')}>
                <input type="radio" name="lang" checked={s.groups.language === o.option} onChange={() => setLanguage(o.option)} className="accent-[var(--c-accent)]" />
                <span>
                  <span className="block text-[14px] font-semibold">{o.label}</span>
                  <span className="block text-[12.5px] text-ink-3">{o.detail}</span>
                </span>
              </label>
            ))}
            {s.groups.language && (
              <Button size="sm" variant="ghost" onClick={() => setLanguage(null)}>
                Auswahl zurücksetzen
              </Button>
            )}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-[13px] font-semibold text-ink-2">Wahlpflichtkurs</legend>
          <div className="space-y-1.5">
            {electives.map((o) => (
              <label key={o.option} className={cn('flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2', s.groups.elective === o.option ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-strong')}>
                <input type="radio" name="elective" checked={s.groups.elective === o.option} onChange={() => setElective(o.option)} className="accent-[var(--c-accent)]" />
                <span>
                  <span className="block text-[14px] font-semibold">{o.label}</span>
                  <span className="block text-[12.5px] text-ink-3">{o.detail}</span>
                </span>
              </label>
            ))}
          </div>
          <Field label="Name des Kurses" htmlFor="el-name" optional className="mt-3">
            <BlurInput id="el-name" value={s.groups.electiveName} onCommit={(v) => setElective(s.groups.elective, v.trim())} placeholder="z. B. Medienwerkstatt" />
          </Field>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-[13px] font-semibold text-ink-2">Förderunterricht</legend>
          <div className="space-y-1.5">
            {support.map((o) => (
              <div key={o.option} className="rounded-xl border border-line px-3 py-2">
                <Checkbox
                  checked={!!s.groups.support?.includes(o.option)}
                  onChange={(v) => {
                    const cur = s.groups.support ?? [];
                    setSupport(v ? [...cur, o.option] : cur.filter((x) => x !== o.option));
                  }}
                  label={
                    <span>
                      <span className="block font-semibold">{o.label}</span>
                      <span className="block text-[12.5px] text-ink-3">
                        {o.lessons.map((l) => ['Mo', 'Di', 'Mi', 'Do', 'Fr'][l.weekday - 1]).join(', ')}, {o.detail}
                      </span>
                    </span>
                  }
                />
              </div>
            ))}
            {s.groups.support == null && <p className="text-[12.5px] text-ink-3">Noch nicht festgelegt – Förderstunden werden als optional angezeigt.</p>}
          </div>
        </fieldset>
      </div>
      <div className="mt-5 border-t border-line pt-4">
        <Switch checked={s.showAllGroups} onChange={(v) => patch((x) => ({ ...x, showAllGroups: v }))} label="Im Stundenplan alle Gruppen anzeigen" description="Sonst siehst du nur deine eigenen Gruppen." />
      </div>
    </Section>
  );
}

function Subjects() {
  const subjects = useStore((st) => st.data.subjects);
  const sorted = [...subjects].sort((a, b) => a.order - b.order);
  const active = sorted.filter((s) => !s.archived);
  const archived = sorted.filter((s) => s.archived);
  return (
    <Section id="faecher" title="Fächer" description="Fächer hinzufügen, bearbeiten, archivieren oder löschen. Nicht belegte Fächer zählen nicht zum Gesamtdurchschnitt.">
      <ul className="divide-y divide-line">
        {active.map((s, i) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 py-2.5">
            <SubjectIcon subject={s} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">{s.name}</span>
              <span className="block text-[12.5px] text-ink-3">
                {s.graded ? 'benotet' : 'unbenotet'}, {s.enrolled ? 'belegt' : 'nicht belegt'}
                {s.weight !== 1 && `, Gewicht ${String(s.weight).replace('.', ',')}`}
                {s.target != null && `, Ziel ${formatAverage(s.target)}`}
              </span>
            </span>
            <div className="flex items-center gap-1">
              <Checkbox checked={s.enrolled} onChange={(v) => saveSubject({ ...s, enrolled: v })} label={<span className="text-[13px]">Belegt</span>} />
              <IconButton icon={ArrowUp} label="Nach oben" size="sm" disabled={i === 0} onClick={() => moveSubject(s.id, -1)} />
              <IconButton icon={ArrowDown} label="Nach unten" size="sm" disabled={i === active.length - 1} onClick={() => moveSubject(s.id, 1)} />
              <IconButton icon={Pencil} label={`${s.name} bearbeiten`} size="sm" onClick={() => openDialog({ kind: 'subject', subject: s })} />
            </div>
          </li>
        ))}
      </ul>
      <Button className="mt-3" variant="ghost" icon={Plus} onClick={() => openDialog({ kind: 'subject' })}>
        Fach hinzufügen
      </Button>
      {archived.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <h3 className="mb-2 text-[13px] font-semibold text-ink-3">Archiviert</h3>
          <ul className="flex flex-wrap gap-2">
            {archived.map((s) => (
              <li key={s.id}>
                <Button size="sm" variant="secondary" onClick={() => openDialog({ kind: 'subject', subject: s })}>
                  {s.name}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Section>
  );
}

function NumberCommit({ id, value, onCommit, min = 0, max = 100, step = 'any' }: { id: string; value: number; onCommit: (n: number) => void; min?: number; max?: number; step?: string }) {
  const [v, setV] = useState(String(value).replace('.', ','));
  const [err, setErr] = useState(false);
  useEffect(() => setV(String(value).replace('.', ',')), [value]);
  return (
    <Input
      id={id}
      inputMode="decimal"
      value={v}
      step={step}
      aria-invalid={err}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        const n = Number(v.replace(',', '.'));
        if (!Number.isFinite(n) || n < min || n > max) {
          setErr(true);
          return;
        }
        setErr(false);
        if (n !== value) onCommit(n);
      }}
    />
  );
}

function Grading() {
  const s = useStore((st) => st.data.settings);
  const g = s.grading;
  const set = (fn: (gr: Settings['grading']) => Settings['grading']) => patch((x) => ({ ...x, grading: fn(x.grading) }), 'Notenberechnung gespeichert');
  return (
    <Section id="noten" title="Noten & Gewichtung" description="Es werden keine offiziellen Gewichtungsregeln deiner Schule angenommen – standardmäßig zählen alle Leistungen gleich.">
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="Gesamtdurchschnitt berechnen">
            <Segmented
              label="Gesamtdurchschnitt"
              value={g.overallMode}
              onChange={(v) => set((x) => ({ ...x, overallMode: v }))}
              options={[
                { value: 'subjects', label: 'Aus Fachdurchschnitten' },
                { value: 'grades', label: 'Über alle Einzelnoten' },
              ]}
            />
          </Field>
          <Field label="Jahresdurchschnitt berechnen">
            <Segmented
              label="Jahresdurchschnitt"
              value={g.yearMode}
              onChange={(v) => set((x) => ({ ...x, yearMode: v }))}
              options={[
                { value: 'combined', label: 'Alle Noten des Jahres' },
                { value: 'terms', label: 'Halbjahre gewichten' },
              ]}
            />
          </Field>
        </div>
        {g.yearMode === 'terms' && (
          <div className="grid max-w-md grid-cols-2 gap-3">
            <Field label="Gewicht 1. Halbjahr" htmlFor="yw1">
              <NumberCommit id="yw1" value={g.yearTermWeights[0]} onCommit={(n) => set((x) => ({ ...x, yearTermWeights: [n, x.yearTermWeights[1]] }))} />
            </Field>
            <Field label="Gewicht 2. Halbjahr" htmlFor="yw2">
              <NumberCommit id="yw2" value={g.yearTermWeights[1]} onCommit={(n) => set((x) => ({ ...x, yearTermWeights: [x.yearTermWeights[0], n] }))} />
            </Field>
          </div>
        )}
        <div>
          <h3 className="mb-2 text-[13px] font-semibold text-ink-2">Gewichtung je Leistungsart</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {ASSESSMENT_TYPES.map((t) => (
              <Field key={t.id} label={t.label} htmlFor={`w-${t.id}`}>
                <NumberCommit id={`w-${t.id}`} value={g.typeWeights[t.id]} onCommit={(n) => set((x) => ({ ...x, typeWeights: { ...x.typeWeights, [t.id]: n } }))} />
              </Field>
            ))}
          </div>
          <p className="mt-2 text-[12.5px] text-ink-3">Beispiel: Klassenarbeit 2 und Test 1 bedeutet, dass eine Klassenarbeit doppelt zählt. Einzelne Noten und Fächer können eigene Gewichtungen haben.</p>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-2xl border border-line p-4">
            <Switch checked={g.plusMinus.enabled} onChange={(v) => set((x) => ({ ...x, plusMinus: { ...x.plusMinus, enabled: v } }))} label="Plus- und Minusnoten" description="z. B. 2+ und 3-" />
            {g.plusMinus.enabled && (
              <div className="grid grid-cols-2 gap-3 pt-2">
                <Field label="Plus zählt als −" htmlFor="pm-plus" hint={`2+ = ${formatAverage(2 - g.plusMinus.plus)}`}>
                  <NumberCommit id="pm-plus" value={g.plusMinus.plus} max={0.5} onCommit={(n) => set((x) => ({ ...x, plusMinus: { ...x.plusMinus, plus: n } }))} />
                </Field>
                <Field label="Minus zählt als +" htmlFor="pm-minus" hint={`2- = ${formatAverage(2 + g.plusMinus.minus)}`}>
                  <NumberCommit id="pm-minus" value={g.plusMinus.minus} max={0.5} onCommit={(n) => set((x) => ({ ...x, plusMinus: { ...x.plusMinus, minus: n } }))} />
                </Field>
              </div>
            )}
          </div>
          <div className="space-y-2 rounded-2xl border border-line p-4">
            <Switch checked={g.allowDecimals} onChange={(v) => set((x) => ({ ...x, allowDecimals: v }))} label="Dezimal- und Zwischennoten" description="z. B. 2,5 oder 2-3" />
            <div className="grid grid-cols-2 gap-3 pt-2">
              <Field label="Gesamtziel (Notenziel)" htmlFor="ov-target" hint="Leer = kein Ziel">
                <BlurInput
                  id="ov-target"
                  inputMode="decimal"
                  value={g.overallTarget != null ? String(g.overallTarget).replace('.', ',') : ''}
                  onCommit={(v) => {
                    const n = v.trim() ? Number(v.replace(',', '.')) : null;
                    if (n != null && (!Number.isFinite(n) || n < 1 || n > 6)) return toast({ tone: 'error', title: 'Das Ziel muss zwischen 1 und 6 liegen' });
                    set((x) => ({ ...x, overallTarget: n }));
                  }}
                />
              </Field>
              <Field label="Gute Note: besser als" htmlFor="good" hint="Für Serien und Auszeichnungen">
                <NumberCommit id="good" value={g.goodThreshold} min={1} max={6} onCommit={(n) => set((x) => ({ ...x, goodThreshold: n }))} />
              </Field>
            </div>
          </div>
        </div>
        <p className="text-[12.5px] text-ink-3">Fachziele legst du direkt beim Fach fest (Fächer → bearbeiten).</p>
      </div>
    </Section>
  );
}

function Appearance() {
  const a = useStore((st) => st.data.settings.appearance);
  return (
    <Section id="design" title="Design">
      <div className="space-y-5">
        <Field label="Erscheinungsbild">
          <Segmented
            label="Erscheinungsbild"
            value={a.theme}
            onChange={(v) => patch((x) => ({ ...x, appearance: { ...x.appearance, theme: v } }))}
            options={[
              { value: 'system', label: <><Monitor className="size-3.5" aria-hidden /> Automatisch</> },
              { value: 'light', label: <><Sun className="size-3.5" aria-hidden /> Hell</> },
              { value: 'dark', label: <><Moon className="size-3.5" aria-hidden /> Dunkel</> },
            ]}
          />
        </Field>
        <Field label="Akzentfarbe">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Akzentfarbe">
            {ACCENTS.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={a.accent === c.id}
                onClick={() => patch((x) => ({ ...x, appearance: { ...x.appearance, accent: c.id as AccentKey } }))}
                className={cn('flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-[13px] font-semibold', a.accent === c.id ? 'border-ink' : 'border-line hover:border-line-strong')}
              >
                <span className="size-6 rounded-full" style={{ background: c.hex }} aria-hidden />
                {c.label}
              </button>
            ))}
          </div>
        </Field>
        <Switch checked={a.reduceMotion} onChange={(v) => patch((x) => ({ ...x, appearance: { ...x.appearance, reduceMotion: v } }))} label="Bewegungen reduzieren" description="Schaltet Animationen ab – zusätzlich zur Systemeinstellung." />
      </div>
    </Section>
  );
}

function Reminders() {
  const r = useStore((st) => st.data.settings.reminders);
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
  const enable = async (v: boolean) => {
    if (v && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        const p = await Notification.requestPermission();
        setPerm(p);
      } catch {
        /* ignorieren */
      }
    }
    patch((x) => ({ ...x, reminders: { ...x.reminders, enabled: v } }), v ? 'Erinnerungen aktiviert' : 'Erinnerungen deaktiviert');
  };
  return (
    <Section id="erinnerungen" title="Erinnerungen" description="Lokale Erinnerungen funktionieren, solange School Hub geöffnet ist (auch in einem Hintergrund-Tab). Ohne Server sind Benachrichtigungen bei geschlossener App nicht möglich.">
      <div className="space-y-3">
        <Switch checked={r.enabled} onChange={enable} label="Erinnerungen aktivieren" description={perm === 'denied' ? 'Benachrichtigungen sind im Browser blockiert – Hinweise erscheinen dann nur in der App.' : perm === 'unsupported' ? 'Dieser Browser unterstützt keine Benachrichtigungen – Hinweise erscheinen in der App.' : undefined} />
        {r.enabled && (
          <div className="space-y-3 rounded-2xl border border-line p-4">
            <Switch checked={r.homework} onChange={(v) => patch((x) => ({ ...x, reminders: { ...x.reminders, homework: v } }))} label="Hausaufgaben" description="Am Vortag um 17:00 Uhr" />
            <Switch checked={r.exams} onChange={(v) => patch((x) => ({ ...x, reminders: { ...x.reminders, exams: v } }))} label="Klassenarbeiten & Tests" description={`${r.examDaysBefore} ${r.examDaysBefore === 1 ? 'Tag' : 'Tage'} vorher um 17:00 Uhr`} />
            {r.exams && (
              <Field label="Tage vor der Prüfung" htmlFor="rem-days">
                <Select id="rem-days" value={String(r.examDaysBefore)} onChange={(e) => patch((x) => ({ ...x, reminders: { ...x.reminders, examDaysBefore: Number(e.target.value) } }))} className="w-40">
                  {[1, 2, 3, 5, 7].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'Tag' : 'Tage'}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Switch checked={r.events} onChange={(v) => patch((x) => ({ ...x, reminders: { ...x.reminders, events: v } }))} label="Termine" description="Je nach Erinnerungszeit des Termins" />
          </div>
        )}
      </div>
    </Section>
  );
}

function Holidays() {
  const data = useStore((st) => st.data);
  const holidays = [...data.holidays].sort((a, b) => a.start.localeCompare(b.start));
  const free = data.events.filter((e) => e.category === 'unterrichtsfrei').sort((a, b) => a.date.localeCompare(b.date));
  return (
    <Section id="ferien" title="Ferien & freie Tage" description="Ferienregion Mecklenburg-Vorpommern (allgemein bildende Schulen). Offizielle Termine laut Landesportal M-V und KMK-Ferienkalender; weitere Jahre bitte ergänzen.">
      <ul className="divide-y divide-line">
        {holidays.map((h) => (
          <li key={h.id}>
            <button type="button" onClick={() => openDialog({ kind: 'holiday', holiday: h })} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-left hover:text-accent">
              <span className="min-w-0 flex-1 text-[14px] font-semibold">{h.name}</span>
              <span className="text-[13px] text-ink-3 tnum">
                {formatDate(h.start)}
                {h.end !== h.start && ` – ${formatDate(h.end)}`}
              </span>
              <Badge tone={h.source === 'official' ? 'good' : 'neutral'}>{h.source === 'official' ? 'offiziell' : 'manuell'}</Badge>
              <span className="w-32 text-right text-[12.5px] text-ink-3">{HOLIDAY_LABEL[h.type]}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="ghost" icon={Plus} onClick={() => openDialog({ kind: 'holiday' })}>
          Ferien hinzufügen
        </Button>
        <Button variant="ghost" icon={CalendarPlus} onClick={() => openDialog({ kind: 'event', defaults: { category: 'unterrichtsfrei', allDay: true } })}>
          Unterrichtsfreien Tag eintragen
        </Button>
      </div>
      {free.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <h3 className="mb-2 text-[13px] font-semibold text-ink-3">Unterrichtsfreie Tage</h3>
          <ul className="space-y-1 text-[13.5px]">
            {free.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => openDialog({ kind: 'event', event: e })} className="hover:text-accent">
                  {formatDate(e.date)}
                  {e.endDate && e.endDate !== e.date ? ` – ${formatDate(e.endDate)}` : ''}: {e.title}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Section>
  );
}

function Periods() {
  const periods = useStore((st) => st.data.periods);
  const brs = breaks(periods);
  return (
    <Section id="zeiten" title="Unterrichtszeiten" description="Unbekannte Zeiten bleiben leer und werden nicht geschätzt. Der untere Teil des Original-Stundenplans war abgeschnitten – weitere Blöcke kannst du ergänzen.">
      <ul className="divide-y divide-line">
        {sortedPeriods(periods).map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => openDialog({ kind: 'period', period: p })} className="flex w-full items-center gap-3 py-2.5 text-left hover:text-accent">
              <span className="w-24 text-[14px] font-semibold">{p.label}</span>
              <span className="text-[13.5px] tnum">{p.start ? `${p.start}–${p.end} Uhr` : 'Uhrzeit nicht bekannt'}</span>
              <span className="ml-auto text-[12.5px] text-ink-3">{[p.units ? `${p.units} × 45 Min.` : null, p.note].filter(Boolean).join(', ')}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[12.5px] text-ink-3">Pausen: {brs.length ? brs.map((b) => `${b.start}–${b.end} (${b.minutes} Min.)`).join(', ') : '–'}</p>
      <Button className="mt-3" variant="ghost" icon={Plus} onClick={() => openDialog({ kind: 'period' })}>
        Block hinzufügen
      </Button>
    </Section>
  );
}

function DataSection() {
  const mode = useStore((st) => st.mode);
  const storage = useStore((st) => st.storage);
  const lastExport = useStore((st) => st.data.settings.lastExportAt);
  const fileRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDemo, setConfirmDemo] = useState(false);
  const [estimate, setEstimate] = useState<{ usage?: number; quota?: number; persisted?: boolean } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const e = await navigator.storage?.estimate?.();
        const persisted = await navigator.storage?.persisted?.();
        setEstimate({ usage: e?.usage, quota: e?.quota, persisted });
      } catch {
        setEstimate(null);
      }
    })();
  }, []);

  const onFile = async (f: File) => {
    try {
      const text = await readFileAsText(f);
      setResult(validateImport(text, new Date().toISOString().slice(0, 10)));
    } catch {
      setResult({ ok: false, errors: ['Die Datei konnte nicht gelesen werden.'], warnings: [], summary: {} });
    }
  };

  return (
    <Section id="daten" title="Daten & Sicherung" description="Alle Daten bleiben lokal auf diesem Gerät. Sie werden nicht automatisch zwischen Geräten synchronisiert – nutze Export und Import, um sie zu übertragen.">
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Button variant="primary" icon={Download} onClick={exportBackup}>
            Sicherung (JSON)
          </Button>
          <Button icon={Download} onClick={exportGradesCsv}>
            Noten als CSV
          </Button>
          <Button icon={Download} onClick={exportCardsCsv}>
            Gelbe Karten als CSV
          </Button>
        </div>
        <p className="text-[13px] text-ink-3">
          Letzte Sicherung: {lastExport ? formatDate(isoTimestampToDate(lastExport), 'medium') : 'noch keine'}.
          {storage === 'indexeddb' ? ' Speicher: IndexedDB' : ' Speicher: nur Arbeitsspeicher'}
          {estimate?.usage != null && `, ${(estimate.usage / 1024 / 1024).toFixed(1).replace('.', ',')} MB belegt`}
          {estimate?.persisted ? ', dauerhaft geschützt.' : '.'} Tipp für iPhone/iPad: Füge die App zum Home-Bildschirm hinzu, damit Safari die Daten nicht nach längerer Nichtnutzung entfernt.
        </p>
        <div className="rounded-2xl border border-line p-4">
          <h3 className="text-[14px] font-semibold">Sicherung importieren</h3>
          <p className="mt-1 text-[13px] text-ink-3">Die Datei wird vollständig geprüft, bevor etwas verändert wird. Der Import ersetzt alle aktuellen Daten {mode === 'demo' ? 'im Demo-Modus' : ''} und lässt sich anschließend rückgängig machen.</p>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
          <Button className="mt-3" icon={Upload} onClick={() => fileRef.current?.click()}>
            Datei auswählen
          </Button>
        </div>
        <div className="rounded-2xl border border-line p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-[14px] font-semibold">
                <FlaskConical className="size-4 text-accent" aria-hidden /> Demo-Modus
              </h3>
              <p className="mt-1 text-[13px] text-ink-3">Zeigt klar gekennzeichnete Beispieldaten in einer separaten Datenbank. Deine echten Daten werden nie vermischt.</p>
            </div>
            {mode === 'demo' ? (
              <Button onClick={() => void exitDemoAndDelete()}>Demo beenden</Button>
            ) : (
              <Button onClick={() => setConfirmDemo(true)}>Demo ansehen</Button>
            )}
          </div>
        </div>
        <div className="rounded-2xl border border-[color-mix(in_oklab,var(--c-bad)_35%,transparent)] p-4">
          <h3 className="text-[14px] font-semibold text-bad">Alle Daten zurücksetzen</h3>
          <p className="mt-1 text-[13px] text-ink-3">Löscht Noten, Karten, Joker, Hausaufgaben, Prüfungen, Termine und Ziele {mode === 'demo' ? 'des Demo-Modus' : ''}. Stundenplan, Regeln und Ferien werden neu eingerichtet.</p>
          <Button className="mt-3" variant="danger" icon={Trash2} onClick={() => setConfirmReset(true)}>
            Zurücksetzen …
          </Button>
        </div>
      </div>

      <Dialog
        open={!!result}
        onClose={() => setResult(null)}
        title={result?.ok ? 'Sicherung prüfen' : 'Import nicht möglich'}
        footer={
          result?.ok ? (
            <>
              <Button variant="ghost" onClick={() => setResult(null)}>
                Abbrechen
              </Button>
              <Button
                variant="danger"
                onClick={async () => {
                  if (!result?.data) return;
                  await useStore.getState().replaceAll(result.data, 'Import');
                  setResult(null);
                  toast({ tone: 'success', title: 'Sicherung importiert', description: 'Rückgängig über ⌘/Strg+Z oder die Suche.', action: { label: 'Rückgängig', onClick: () => useStore.getState().undo() }, undo: true });
                }}
              >
                Aktuelle Daten ersetzen
              </Button>
            </>
          ) : (
            <Button variant="primary" onClick={() => setResult(null)}>
              Schließen
            </Button>
          )
        }
      >
        {result && (
          <div className="space-y-3 text-[14px]">
            {result.ok ? (
              <>
                {result.mode === 'demo' && <p className="rounded-xl bg-accent-soft px-3 py-2">Achtung: Diese Datei enthält Demo-Daten.</p>}
                <p>{result.exportedAt ? `Erstellt am ${formatDate(isoTimestampToDate(result.exportedAt), 'medium')}.` : ''} Enthalten:</p>
                <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-[13.5px]">
                  {[
                    ['Noten', result.summary.grades],
                    ['Gelbe Karten', result.summary.cards],
                    ['Joker', result.summary.jokers],
                    ['Hausaufgaben', result.summary.homework],
                    ['Prüfungen', result.summary.exams],
                    ['Termine', result.summary.events],
                    ['Fächer', result.summary.subjects],
                    ['Stundenplan-Einträge', result.summary.lessons],
                  ].map(([l, v]) => (
                    <li key={l as string} className="flex justify-between">
                      <span className="text-ink-3">{l}</span>
                      <strong>{v ?? 0}</strong>
                    </li>
                  ))}
                </ul>
                {result.warnings.length > 0 && (
                  <ul className="space-y-1 text-[12.5px] text-ink-3">
                    {result.warnings.slice(0, 5).map((w) => (
                      <li key={w}>Hinweis: {w}</li>
                    ))}
                  </ul>
                )}
                <p className="text-[13px] text-ink-3">Tipp: Exportiere vorher eine Sicherung deiner aktuellen Daten.</p>
              </>
            ) : (
              <>
                <p>Die Datei wurde geprüft und nicht übernommen. Deine Daten sind unverändert.</p>
                <ul className="list-disc space-y-1 pl-5 text-[13px] text-bad">
                  {result.errors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </Dialog>
      <ConfirmDialog open={confirmReset} onClose={() => setConfirmReset(false)} title="Wirklich alle Daten zurücksetzen?" danger confirmLabel="Endgültig zurücksetzen" requireText="LÖSCHEN" onConfirm={() => void useStore.getState().resetAll().then(() => toast({ tone: 'success', title: 'Daten zurückgesetzt', action: { label: 'Rückgängig', onClick: () => useStore.getState().undo() }, undo: true }))}>
        Diese Aktion entfernt alle Einträge. Exportiere vorher eine Sicherung, wenn du die Daten behalten möchtest. Bis zum Neuladen der App kannst du das Zurücksetzen noch rückgängig machen.
      </ConfirmDialog>
      <ConfirmDialog open={confirmDemo} onClose={() => setConfirmDemo(false)} title="Demo-Modus starten?" confirmLabel="Demo starten" onConfirm={() => void useStore.getState().switchMode('demo')}>
        Du wechselst zu einer separaten Datenbank mit Beispieldaten. Deine echten Daten bleiben unverändert und sind nach „Demo beenden“ sofort wieder da.
      </ConfirmDialog>
    </Section>
  );
}

function About() {
  return (
    <Section id="info" title="Über School Hub">
      <div className="space-y-2 text-[13.5px] leading-relaxed text-ink-2">
        <p className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-good" aria-hidden />
          Deine Schul- und Notendaten werden ausschließlich lokal in deinem Browser gespeichert und nicht an externe Dienste übertragen. Es gibt keine Registrierung und keine Werbung.
        </p>
        <p className="flex items-start gap-2">
          <Bell className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
          Hinweise im Dashboard sind regelbasiert aus deinen Daten berechnet – es wird keine künstliche Intelligenz verwendet.
        </p>
        <p className="flex items-start gap-2">
          <Database className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
          Ferientermine: Landesportal Mecklenburg-Vorpommern und KMK-Ferienkalender (Stand 09.10.2025). Feiertage nach dem Feiertagsgesetz M-V inklusive Frauentag.
        </p>
        <p className="text-ink-3">Version 1.0.0 · gespeichert am {formatDate(isoTimestampToDate(nowIso()))}</p>
      </div>
    </Section>
  );
}

export default function SettingsPage() {
  useDocumentTitle('Einstellungen');
  const location = useLocation();
  useEffect(() => {
    if (location.hash) {
      const el = document.getElementById(location.hash.slice(1));
      if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    }
  }, [location.hash]);
  return (
    <div>
      <PageHeader title="Einstellungen" description="Alle Änderungen werden automatisch gespeichert." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_1fr]">
        <nav className="no-print hidden lg:block" aria-label="Einstellungsbereiche">
          <ul className="sticky top-8 space-y-0.5">
            {SECTIONS.map(([id, label]) => (
              <li key={id}>
                <a href={`#/einstellungen#${id}`} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className="block rounded-lg px-3 py-1.5 text-[13.5px] font-medium text-ink-2 hover:bg-sunken hover:text-ink">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 space-y-4">
          <Profile />
          <Terms />
          <Groups />
          <Subjects />
          <Grading />
          <Appearance />
          <Reminders />
          <Holidays />
          <Periods />
          <DataSection />
          <About />
        </div>
      </div>
    </div>
  );
}
