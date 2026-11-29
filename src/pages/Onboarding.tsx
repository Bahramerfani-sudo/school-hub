import { useState } from 'react';
import { ArrowLeft, Check, FlaskConical, Monitor, Moon, Sun } from 'lucide-react';
import { ACCENTS } from '../domain/constants';
import { formatDate } from '../domain/dates';
import { termLabel } from '../domain/grades';
import { groupOptions } from '../domain/timetable';
import type { AccentKey, ThemeMode } from '../domain/types';
import { useStore } from '../data/store';
import { setLanguage, updateSettings } from '../data/actions';
import { cn } from '../lib/cn';
import { LogoMark } from '../components/layout/Brand';
import { ThemeSync } from '../components/layout/services';
import { Button, Checkbox, Field, Input, Segmented, Switch } from '../components/ui/primitives';

const STEPS = ['Willkommen', 'Über dich', 'Deine Kurse', 'Noten', 'Design'];

export default function Onboarding() {
  const data = useStore((s) => s.data);
  const s = data.settings;
  const [step, setStep] = useState(0);
  const [name, setName] = useState(s.profile.name);
  const [className, setClassName] = useState(s.profile.className);
  const [school, setSchool] = useState(s.profile.school);
  const [language, setLang] = useState<string | null>(s.groups.language);
  const [elective, setElective] = useState<string | null>(s.groups.elective);
  const [support, setSupport] = useState<string[]>(s.groups.support ?? []);
  const [plusMinus, setPlusMinus] = useState(s.grading.plusMinus.enabled);
  const [theme, setTheme] = useState<ThemeMode>(s.appearance.theme);
  const [accent, setAccent] = useState<AccentKey>(s.appearance.accent);
  const langs = groupOptions(data.lessons, 'language');
  const electives = groupOptions(data.lessons, 'elective');
  const supports = groupOptions(data.lessons, 'support');

  const finish = () => {
    if (language !== s.groups.language) setLanguage(language);
    updateSettings(
      (x) => ({
        ...x,
        profile: { ...x.profile, name: name.trim(), className: className.trim(), school: school.trim() },
        groups: { ...x.groups, elective, support },
        grading: { ...x.grading, plusMinus: { ...x.grading.plusMinus, enabled: plusMinus } },
        appearance: { ...x.appearance, theme, accent },
        onboarded: true,
      }),
      'Einrichtung abgeschlossen',
      'Willkommen bei School Hub',
    );
  };

  const preview = (patch: Partial<{ theme: ThemeMode; accent: AccentKey }>) => {
    if (patch.theme) setTheme(patch.theme);
    if (patch.accent) setAccent(patch.accent);
    updateSettings((x) => ({ ...x, appearance: { ...x.appearance, ...patch } }));
  };

  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <ThemeSync />
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-5 pb-10 pt-8 sm:pt-16">
        <div className="mb-8 flex items-center gap-3">
          <LogoMark className="size-9" />
          <span className="font-display text-[19px] font-semibold">School Hub</span>
          {step > 0 && (
            <ol className="ml-auto flex gap-1.5" aria-label="Fortschritt">
              {STEPS.map((label, i) => (
                <li key={label} aria-current={i === step ? 'step' : undefined} className={cn('h-1.5 w-6 rounded-full', i <= step ? 'bg-accent' : 'bg-line-strong')}>
                  <span className="sr-only">{label}</span>
                </li>
              ))}
            </ol>
          )}
        </div>

        {step === 0 && (
          <div className="flex flex-1 flex-col justify-center">
            <h1 className="font-display text-[40px] font-semibold leading-[1.05] sm:text-[56px]">Dein Schulalltag an einem Ort.</h1>
            <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-ink-2">
              Noten mit Durchschnitten und Notenrechner, dein Stundenplan mit Live-Anzeige, gelbe Karten, Joker, Hausaufgaben, Prüfungen und Ferien in Mecklenburg-Vorpommern. Alles bleibt lokal auf deinem Gerät.
            </p>
            <p className="mt-3 text-[14px] text-ink-3">Dein Stundenplan und die Schulregeln sind bereits eingerichtet. Noten, Karten und Joker starten leer.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" variant="primary" onClick={() => setStep(1)}>
                Einrichten
              </Button>
              <Button size="lg" variant="secondary" icon={FlaskConical} onClick={() => void useStore.getState().switchMode('demo')}>
                Erst die Demo ansehen
              </Button>
            </div>
          </div>
        )}

        {step === 1 && (
          <section className="space-y-5">
            <h1 className="font-display text-[32px] font-semibold">Über dich</h1>
            <p className="text-[15px] text-ink-2">Für die persönliche Begrüßung. Alles ist optional und später änderbar.</p>
            <Field label="Vorname" htmlFor="ob-name">
              <Input id="ob-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Klasse" htmlFor="ob-class">
                <Input id="ob-class" value={className} onChange={(e) => setClassName(e.target.value)} placeholder="z. B. 8b" />
              </Field>
              <Field label="Schule" htmlFor="ob-school">
                <Input id="ob-school" value={school} onChange={(e) => setSchool(e.target.value)} />
              </Field>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="space-y-6">
            <div>
              <h1 className="font-display text-[32px] font-semibold">Deine Kurse</h1>
              <p className="mt-2 text-[15px] text-ink-2">Damit der Stundenplan nur deine Gruppen zeigt und nur deine Fächer in den Durchschnitt einfließen.</p>
            </div>
            <fieldset>
              <legend className="mb-2 text-[14px] font-semibold">Fremdsprache</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {langs.map((o) => (
                  <button key={o.option} type="button" onClick={() => setLang(o.option)} aria-pressed={language === o.option} className={cn('rounded-2xl border px-4 py-3 text-left', language === o.option ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:border-line-strong')}>
                    <span className="block text-[15px] font-semibold">{o.label}</span>
                    <span className="block text-[12.5px] text-ink-3">{o.detail}</span>
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-[14px] font-semibold">Wahlpflichtkurs (Montag, 4. Block)</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {electives.map((o) => (
                  <button key={o.option} type="button" onClick={() => setElective(o.option)} aria-pressed={elective === o.option} className={cn('rounded-2xl border px-4 py-3 text-left', elective === o.option ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:border-line-strong')}>
                    <span className="block text-[15px] font-semibold">{o.label}</span>
                    <span className="block text-[12.5px] text-ink-3">{o.detail}</span>
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-[14px] font-semibold">Förderunterricht (0. Block)</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {supports.map((o) => (
                  <div key={o.option} className="rounded-2xl border border-line bg-surface px-3 py-2">
                    <Checkbox checked={support.includes(o.option)} onChange={(v) => setSupport((cur) => (v ? [...cur, o.option] : cur.filter((x) => x !== o.option)))} label={<span><span className="block font-semibold">{o.label}</span><span className="block text-[12px] text-ink-3">{o.detail}</span></span>} />
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[12.5px] text-ink-3">Keine Auswahl = kein Förderunterricht. Die Uhrzeit des 0. Blocks ist nicht bekannt und kann später ergänzt werden.</p>
            </fieldset>
          </section>
        )}

        {step === 3 && (
          <section className="space-y-5">
            <h1 className="font-display text-[32px] font-semibold">Noten</h1>
            <p className="text-[15px] text-ink-2">Standardmäßig zählen alle Leistungen gleich. Eigene Gewichtungen kannst du in den Einstellungen festlegen.</p>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <Switch checked={plusMinus} onChange={setPlusMinus} label="Ich bekomme Noten mit Plus und Minus" description="z. B. 2+ (= 1,75) oder 3- (= 3,25) – Umrechnung später anpassbar." />
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <h2 className="text-[14px] font-semibold">Halbjahre (Voreinstellung)</h2>
              <ul className="mt-2 space-y-1 text-[13.5px] text-ink-2">
                {s.terms.slice(0, 2).map((t) => (
                  <li key={t.id}>
                    {termLabel(t)}: {formatDate(t.start)} – {formatDate(t.end)}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[12.5px] text-ink-3">Wechsel zu Beginn der Winterferien. Weicht das bei deiner Schule ab, passe es unter Einstellungen → Schuljahr an. Pro Halbjahr gibt es neue Joker.</p>
            </div>
          </section>
        )}

        {step === 4 && (
          <section className="space-y-6">
            <h1 className="font-display text-[32px] font-semibold">Design</h1>
            <Field label="Erscheinungsbild">
              <Segmented
                label="Erscheinungsbild"
                value={theme}
                onChange={(v) => preview({ theme: v })}
                options={[
                  { value: 'system', label: <><Monitor className="size-3.5" aria-hidden /> Automatisch</> },
                  { value: 'light', label: <><Sun className="size-3.5" aria-hidden /> Hell</> },
                  { value: 'dark', label: <><Moon className="size-3.5" aria-hidden /> Dunkel</> },
                ]}
              />
            </Field>
            <Field label="Akzentfarbe">
              <div className="flex flex-wrap gap-2">
                {ACCENTS.map((c) => (
                  <button key={c.id} type="button" aria-pressed={accent === c.id} onClick={() => preview({ accent: c.id })} className={cn('flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-[13px] font-semibold', accent === c.id ? 'border-ink' : 'border-line')}>
                    <span className="size-6 rounded-full" style={{ background: c.hex }} aria-hidden />
                    {c.label}
                  </button>
                ))}
              </div>
            </Field>
          </section>
        )}

        {step > 0 && (
          <div className="mt-auto flex items-center justify-between gap-3 pt-10">
            <Button variant="ghost" icon={ArrowLeft} onClick={() => setStep(step - 1)}>
              Zurück
            </Button>
            {step < STEPS.length - 1 ? (
              <Button variant="primary" size="lg" onClick={() => setStep(step + 1)}>
                Weiter
              </Button>
            ) : (
              <Button variant="primary" size="lg" icon={Check} onClick={finish}>
                Los geht’s
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
