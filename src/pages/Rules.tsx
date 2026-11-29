import { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { HOLIDAY_RULE_TEXT, MEASURES, MEASURE_LEVELS } from '../domain/constants';
import { useStore } from '../data/store';
import { deleteRule, saveRule } from '../data/actions';
import { useDocumentTitle } from '../lib/hooks';
import { cn } from '../lib/cn';
import { PageHeader } from '../components/layout/AppShell';
import { Badge, Button, Card, IconButton, Input } from '../components/ui/primitives';

/** Das Schulmotto – jedes Wort ist so gesetzt, wie es klingt. */
function Motto() {
  return (
    <section className="relative overflow-hidden rounded-[28px] border border-line bg-surface px-6 py-10 sm:px-12 sm:py-14" aria-label="Schulmotto">
      <p className="mb-6 text-[13px] font-semibold text-ink-3">Unser Schulmotto</p>
      <h2 className="font-display leading-[0.98] text-ink" style={{ fontSize: 'clamp(2.6rem, 7.5vw, 5.5rem)' }}>
        <span className="motto-word block font-semibold" style={{ animationDelay: '0ms' }}>
          Friedlich.
        </span>
        <span className="motto-word block font-bold" style={{ animationDelay: '140ms' }}>
          Freundlich.
        </span>
        <span className="motto-word block font-extralight text-ink-2" style={{ animationDelay: '280ms' }}>
          Leise.
        </span>
        <span className="motto-word motto-slow block font-medium" style={{ animationDelay: '420ms' }}>
          Langsam.
        </span>
      </h2>
      <style>{`
        @keyframes motto-in { from { opacity: 0; transform: translateY(0.18em); } to { opacity: 1; transform: none; } }
        @keyframes motto-slow { from { letter-spacing: -0.02em; } to { letter-spacing: 0.14em; } }
        .motto-word { animation: motto-in 700ms cubic-bezier(.2,.8,.2,1) both; }
        .motto-slow { letter-spacing: 0.14em; animation: motto-in 700ms cubic-bezier(.2,.8,.2,1) both, motto-slow 2600ms cubic-bezier(.3,0,.2,1) 500ms both; }
      `}</style>
    </section>
  );
}

function RuleRow({ id, text, official, index }: { id: string; text: string; official: boolean; index: number }) {
  const [edit, setEdit] = useState(false);
  const [value, setValue] = useState(text);
  const [error, setError] = useState<string | null>(null);
  return (
    <li className="flex items-start gap-4 py-4">
      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full text-[14px] font-bold tnum', official ? 'bg-ink text-page' : 'bg-sunken text-ink-2')}>{index}</span>
      <div className="min-w-0 flex-1 pt-1">
        {edit ? (
          <div className="flex gap-2">
            <Input aria-label="Regeltext" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
            <IconButton
              icon={Check}
              label="Speichern"
              variant="soft"
              onClick={() => {
                const r = saveRule(value, id);
                if (r.ok) setEdit(false);
                else setError(r.errors[0]);
              }}
            />
            <IconButton icon={X} label="Abbrechen" onClick={() => { setValue(text); setEdit(false); }} />
          </div>
        ) : (
          <p className="text-[16px] leading-relaxed">{text}</p>
        )}
        {error && <p className="mt-1 text-[12.5px] text-bad">{error}</p>}
        <div className="mt-1">{official ? <Badge>Offizielle Regel</Badge> : <Badge tone="accent">Eigene Regel</Badge>}</div>
      </div>
      {!official && !edit && (
        <div className="flex shrink-0 gap-1">
          <IconButton icon={Pencil} label="Regel bearbeiten" size="sm" onClick={() => setEdit(true)} />
          <IconButton icon={Trash2} label="Regel löschen" size="sm" onClick={() => deleteRule(id)} />
        </div>
      )}
    </li>
  );
}

export default function Rules() {
  useDocumentTitle('Schulregeln');
  const rules = useStore((s) => s.data.rules);
  const official = rules.filter((r) => r.official).sort((a, b) => a.order - b.order);
  const own = rules.filter((r) => !r.official).sort((a, b) => a.order - b.order);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <PageHeader title="Schulregeln" description="Die offiziellen Regeln deiner Schule. Eigene Notizen kannst du ergänzen – sie werden klar als eigene Regeln gekennzeichnet." />
      <Motto />
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Offizielle Regeln">
          <ol className="divide-y divide-line">
            {official.map((r, i) => (
              <RuleRow key={r.id} id={r.id} text={r.text} official index={i + 1} />
            ))}
          </ol>
        </Card>
        <Card title="Gelbe Karten: Maßnahmenstufen" description={HOLIDAY_RULE_TEXT}>
          <ol className="space-y-4">
            {MEASURE_LEVELS.map((l) => (
              <li key={l} className="flex gap-3">
                <span className="flex h-10 w-8 shrink-0 items-center justify-center rounded-[5px] bg-yellow-card text-[14px] font-bold text-yellow-ink">{l}</span>
                <div>
                  <div className="text-[14.5px] font-semibold">
                    {l} gelbe Karten: {MEASURES[l].title}
                  </div>
                  <div className="text-[13.5px] leading-relaxed text-ink-2">{MEASURES[l].text}</div>
                </div>
              </li>
            ))}
          </ol>
        </Card>
        <Card className="lg:col-span-2" title="Eigene Regeln und Notizen">
          {own.length > 0 && (
            <ol className="mb-4 divide-y divide-line">
              {own.map((r, i) => (
                <RuleRow key={r.id} id={r.id} text={r.text} official={false} index={official.length + i + 1} />
              ))}
            </ol>
          )}
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const r = saveRule(text);
              if (r.ok) {
                setText('');
                setError(null);
              } else setError(r.errors[0]);
            }}
          >
            <Input aria-label="Neue Regel" value={text} onChange={(e) => setText(e.target.value)} placeholder="Weitere Regel hinzufügen …" className="min-w-[14rem] flex-1" />
            <Button type="submit" variant="soft" icon={Plus}>
              Hinzufügen
            </Button>
          </form>
          {error && <p className="mt-2 text-[12.5px] text-bad">{error}</p>}
        </Card>
      </div>
    </div>
  );
}
