import { useMemo, useState } from 'react';
import { FlaskConical, Plus, RotateCcw, X } from 'lucide-react';
import { ASSESSMENT_TYPES } from '../../domain/constants';
import {
  computeSubjectStats,
  countNeeded,
  floor2,
  formatAverage,
  formatGradeValue,
  gradeItems,
  overallAverage,
  parseGradeInput,
  requiredGradeForOverall,
  requiredGradeForTarget,
  requiredSubjectAverage,
  buildOverallContext,
  simulateStats,
  subjectInfluence,
  sumContext,
  worstSufficientGrade,
  type RequiredResult,
} from '../../domain/grades';
import type { AssessmentType } from '../../domain/types';
import { useStore } from '../../data/store';
import { cn } from '../../lib/cn';
import { Badge, Button, Card, Field, IconButton, Input, ScrollX, Segmented, Select } from '../ui/primitives';
import { GradeBadge, SubjectName } from '../ui/bits';
import { scopeGrades, scopeLabel, type GradeScope } from './ScopeSelect';

const parseNum = (s: string) => Number(s.replace(',', '.'));

function useSimBase(scope: GradeScope) {
  const data = useStore((s) => s.data);
  return useMemo(() => {
    const grades = scopeGrades(data.grades, scope, data.settings.terms);
    return { data, grades, stats: computeSubjectStats(data.subjects, grades, data.settings.grading) };
  }, [data, scope]);
}

function RequiredOutcome({ r, target, opts }: { r: RequiredResult; target: number; opts: Parameters<typeof worstSufficientGrade>[1] }) {
  if (r.status === 'impossible') {
    return (
      <div className="rounded-2xl bg-[color-mix(in_oklab,var(--c-bad)_10%,transparent)] p-4">
        <p className="text-[15px] font-semibold">Mit einer einzelnen weiteren Note ist {formatAverage(target)} mathematisch nicht erreichbar.</p>
        <p className="mt-1 text-[13.5px] text-ink-2">
          Selbst mit einer 1 käme der Durchschnitt auf {formatAverage(r.bestPossible)}. Rechnerisch wäre eine {formatAverage(r.required)} nötig – besser als 1 geht nicht.
        </p>
      </div>
    );
  }
  if (r.status === 'always') {
    return (
      <div className="rounded-2xl bg-[color-mix(in_oklab,var(--c-good)_12%,transparent)] p-4">
        <p className="text-[15px] font-semibold">Das Ziel bleibt mit jeder Note erreicht.</p>
        <p className="mt-1 text-[13.5px] text-ink-2">Auch mit einer 6 läge der Durchschnitt bei {formatAverage(r.worstPossible)}.</p>
      </div>
    );
  }
  const worst = worstSufficientGrade(r.required, opts);
  return (
    <div className="rounded-2xl bg-accent-soft p-4">
      <p className="text-[13px] text-ink-2">Du brauchst eine Note von</p>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
        <span className="text-[40px] font-semibold leading-none">{formatAverage(floor2(r.required))}</span>
        <span className="text-[15px] font-semibold">oder besser</span>
      </p>
      <p className="mt-2 text-[13.5px] text-ink-2">
        {worst ? (
          <>
            Als ganze{opts.plusMinus.enabled ? ' bzw. Plus/Minus-' : ''} Note reicht eine <strong className="text-ink">{worst.label}</strong>.
          </>
        ) : null}{' '}
        Mit einer 1 käme der Durchschnitt auf {formatAverage(r.bestPossible)}, mit einer 6 auf {formatAverage(r.worstPossible)}.
      </p>
    </div>
  );
}

function RequiredSection({ scope }: { scope: GradeScope }) {
  const { data, stats } = useSimBase(scope);
  const g = data.settings.grading;
  const opts = { plusMinus: g.plusMinus, allowDecimals: g.allowDecimals };
  const counted = stats.filter((s) => s.counted);
  const [mode, setMode] = useState<'subject' | 'overall'>('subject');
  const [subjectId, setSubjectId] = useState(counted[0]?.subject.id ?? '');
  const [type, setType] = useState<AssessmentType>('test');
  const [target, setTarget] = useState('2,0');
  const subject = data.subjects.find((s) => s.id === subjectId);
  const weight = subject?.typeWeights?.[type] ?? g.typeWeights[type] ?? 1;
  const t = parseNum(target);
  const valid = Number.isFinite(t) && t >= 1 && t <= 6;
  const stat = stats.find((s) => s.subject.id === subjectId);

  let result: RequiredResult | null = null;
  let current: number | null = null;
  if (valid && stat) {
    if (mode === 'subject') {
      const ctx = sumContext(gradeItems(stat.grades, stat.subject, g));
      result = requiredGradeForTarget(ctx, t, weight);
      current = stat.average;
    } else {
      result = requiredGradeForOverall(stats, subjectId, t, weight, g);
      current = overallAverage(stats, g);
    }
  }

  return (
    <Card title="Welche Note brauche ich?" description="Berechnet die nötige Note für die nächste Leistung – auf Basis deiner echten Noten im gewählten Zeitraum.">
      <div className="space-y-4">
        <Segmented
          label="Ziel"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'subject', label: 'Fachdurchschnitt' },
            { value: 'overall', label: 'Gesamtdurchschnitt' },
          ]}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label={mode === 'subject' ? 'Fach' : 'Fach der nächsten Note'} htmlFor="sim-subject">
            <Select id="sim-subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              {counted.map((s) => (
                <option key={s.subject.id} value={s.subject.id}>
                  {s.subject.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Nächste Leistung" htmlFor="sim-type" hint={`Gewichtung ${String(weight).replace('.', ',')}×`}>
            <Select id="sim-type" value={type} onChange={(e) => setType(e.target.value as AssessmentType)}>
              {ASSESSMENT_TYPES.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Gewünschter Durchschnitt" htmlFor="sim-target" error={!valid ? 'Zwischen 1 und 6 eingeben.' : null}>
            <Input id="sim-target" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
          </Field>
        </div>
        {stat && (
          <p className="text-[13px] text-ink-3">
            Aktuell: {mode === 'subject' ? `${stat.subject.name} ${formatAverage(current)}` : `Gesamt ${formatAverage(current)}`} ({scopeLabel(scope, data.settings.terms)})
          </p>
        )}
        {result && valid && <RequiredOutcome r={result} target={t} opts={opts} />}
      </div>
    </Card>
  );
}

interface SimGrade {
  id: number;
  subjectId: string;
  raw: string;
  type: AssessmentType;
}

function WhatIfSection({ scope }: { scope: GradeScope }) {
  const { data, grades, stats } = useSimBase(scope);
  const g = data.settings.grading;
  const opts = { plusMinus: g.plusMinus, allowDecimals: g.allowDecimals };
  const counted = stats.filter((s) => s.counted);
  const [items, setItems] = useState<SimGrade[]>([]);
  const [subjectId, setSubjectId] = useState(counted[0]?.subject.id ?? '');
  const [raw, setRaw] = useState('1');
  const [type, setType] = useState<AssessmentType>('klassenarbeit');
  const [error, setError] = useState<string | null>(null);

  const additions = items
    .map((i) => {
      const p = parseGradeInput(i.raw, opts);
      return p.ok ? { subjectId: i.subjectId, value: p.value, type: i.type } : null;
    })
    .filter(Boolean) as { subjectId: string; value: number; type: AssessmentType }[];
  const sim = simulateStats(data.subjects, grades, g, additions);
  const before = overallAverage(stats, g);
  const after = overallAverage(sim, g);
  const touched = [...new Set(items.map((i) => i.subjectId))];

  const add = () => {
    const p = parseGradeInput(raw, opts);
    if (!p.ok) return setError(p.error);
    setError(null);
    setItems((list) => [...list, { id: Date.now() + Math.random(), subjectId, raw: p.raw, type }]);
  };

  return (
    <Card
      title="Was wäre, wenn …?"
      description="Spiele hypothetische Noten durch. Simulationen werden nie gespeichert."
      action={
        items.length > 0 && (
          <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => setItems([])}>
            Zurücksetzen
          </Button>
        )
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_7rem_1fr_auto] sm:items-end">
          <Field label="Fach" htmlFor="wi-subject">
            <Select id="wi-subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              {counted.map((s) => (
                <option key={s.subject.id} value={s.subject.id}>
                  {s.subject.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Note" htmlFor="wi-raw">
            <Input id="wi-raw" value={raw} onChange={(e) => setRaw(e.target.value)} inputMode="decimal" />
          </Field>
          <Field label="Leistungsart" htmlFor="wi-type">
            <Select id="wi-type" value={type} onChange={(e) => setType(e.target.value as AssessmentType)}>
              {ASSESSMENT_TYPES.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </Select>
          </Field>
          <Button variant="soft" icon={Plus} onClick={add}>
            Hinzufügen
          </Button>
        </div>
        {error && <p className="text-[13px] font-medium text-bad">{error}</p>}
        {items.length > 0 ? (
          <>
            <ul className="flex flex-wrap gap-2" aria-label="Simulierte Noten">
              {items.map((i) => (
                <li key={i.id} className="inline-flex items-center gap-2 rounded-full border border-dashed border-line-strong py-1 pl-1 pr-1.5 text-[13px]">
                  <GradeBadge value={parseGradeInput(i.raw, opts).ok ? (parseGradeInput(i.raw, opts) as { value: number }).value : 3} raw={i.raw} size="sm" />
                  {data.subjects.find((s) => s.id === i.subjectId)?.name} · {ASSESSMENT_TYPES.find((x) => x.id === i.type)?.label}
                  <IconButton icon={X} label="Simulierte Note entfernen" size="sm" className="size-6" onClick={() => setItems((l) => l.filter((x) => x.id !== i.id))} />
                </li>
              ))}
            </ul>
            <div className="rounded-2xl border border-dashed border-line-strong p-4">
              <div className="mb-3 flex items-center gap-2">
                <FlaskConical className="size-4 text-accent" aria-hidden />
                <Badge tone="accent">Simulation</Badge>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="text-[13px] text-ink-3">Gesamtdurchschnitt</div>
                  <div className="mt-1 text-[22px] font-semibold tnum">
                    {formatAverage(before)} → {formatAverage(after)}
                  </div>
                  {before != null && after != null && <div className={cn('text-[13px] font-semibold', after < before ? 'text-good' : after > before ? 'text-warn' : 'text-ink-3')}>{after < before ? 'besser' : after > before ? 'schlechter' : 'gleich'} um {formatAverage(Math.abs(after - before))}</div>}
                </div>
                <ul className="space-y-1 text-[13.5px]">
                  {touched.map((sid) => {
                    const b = stats.find((s) => s.subject.id === sid)?.average ?? null;
                    const a = sim.find((s) => s.subject.id === sid)?.average ?? null;
                    return (
                      <li key={sid} className="flex items-center justify-between gap-2">
                        <SubjectName subject={data.subjects.find((s) => s.id === sid)} />
                        <span className="tnum">
                          {formatAverage(b)} → <strong>{formatAverage(a)}</strong>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </>
        ) : (
          <p className="text-[13.5px] text-ink-3">Beispiel: „Was passiert, wenn ich eine 4 in der nächsten Klassenarbeit bekomme?“ – Fach wählen, Note 4, Klassenarbeit, Hinzufügen.</p>
        )}
      </div>
    </Card>
  );
}

function HowManySection({ scope }: { scope: GradeScope }) {
  const { data, stats } = useSimBase(scope);
  const g = data.settings.grading;
  const counted = stats.filter((s) => s.counted);
  const [mode, setMode] = useState<'subject' | 'overall'>('subject');
  const [subjectId, setSubjectId] = useState(counted[0]?.subject.id ?? '');
  const [value, setValue] = useState('1');
  const [type, setType] = useState<AssessmentType>('test');
  const [target, setTarget] = useState('2,0');
  const stat = stats.find((s) => s.subject.id === subjectId);
  const t = parseNum(target);
  const v = parseNum(value);
  const weight = stat?.subject.typeWeights?.[type] ?? g.typeWeights[type] ?? 1;
  let n: number | null | undefined;
  let note = '';
  if (stat && Number.isFinite(t) && Number.isFinite(v) && t >= 1 && t <= 6 && v >= 1 && v <= 6) {
    if (mode === 'subject') {
      n = countNeeded(sumContext(gradeItems(stat.grades, stat.subject, g)), t, v, weight);
    } else if (g.overallMode === 'grades') {
      const items = stats.filter((s) => s.counted).flatMap((s) => gradeItems(s.grades, s.subject, g));
      n = countNeeded(sumContext(items), t, v, weight);
    } else {
      const oc = buildOverallContext(stats, subjectId, g);
      if (oc) {
        const need = requiredSubjectAverage(oc, t);
        if (need < 1) {
          n = null;
          note = `Selbst ein Fachdurchschnitt von 1,00 in ${stat.subject.name} reicht nicht für ${formatAverage(t)} gesamt.`;
        } else n = countNeeded(oc.subjectCtx, need, v, weight);
      }
    }
  }
  return (
    <Card title="Wie viele gute Noten brauche ich?" description="Anzahl gleicher Noten, bis das Ziel erreicht ist.">
      <div className="space-y-4">
        <Segmented label="Ziel" value={mode} onChange={setMode} options={[{ value: 'subject', label: 'Fachdurchschnitt' }, { value: 'overall', label: 'Gesamtdurchschnitt' }]} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <Field label="Fach" htmlFor="hm-subject">
            <Select id="hm-subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              {counted.map((s) => (
                <option key={s.subject.id} value={s.subject.id}>
                  {s.subject.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Note" htmlFor="hm-value">
            <Input id="hm-value" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
          </Field>
          <Field label="Leistungsart" htmlFor="hm-type">
            <Select id="hm-type" value={type} onChange={(e) => setType(e.target.value as AssessmentType)}>
              {ASSESSMENT_TYPES.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Ziel" htmlFor="hm-target">
            <Input id="hm-target" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
          </Field>
        </div>
        {n === 0 && <p className="rounded-2xl bg-[color-mix(in_oklab,var(--c-good)_12%,transparent)] p-4 text-[15px] font-semibold">Ziel bereits erreicht.</p>}
        {n != null && n > 0 && (
          <p className="rounded-2xl bg-accent-soft p-4 text-[15px]">
            Du brauchst <strong className="text-[22px]">{n}</strong> {n === 1 ? 'weitere Note' : 'weitere Noten'} von {formatGradeValue(v)}, um {formatAverage(t)} zu erreichen.
          </p>
        )}
        {n === null && <p className="rounded-2xl bg-[color-mix(in_oklab,var(--c-bad)_10%,transparent)] p-4 text-[14px] font-semibold">{note || `Mit Noten von ${formatGradeValue(v)} lässt sich ${formatAverage(t)} nicht erreichen – die Note muss besser als das Ziel sein.`}</p>}
      </div>
    </Card>
  );
}

function InfluenceSection({ scope }: { scope: GradeScope }) {
  const { data, grades } = useSimBase(scope);
  const rows = useMemo(() => subjectInfluence(data.subjects, grades, data.settings.grading), [data.subjects, grades, data.settings.grading]);
  return (
    <Card title="Welche Fächer beeinflussen deinen Gesamtdurchschnitt am stärksten?" description="So stark würde sich der Gesamtdurchschnitt durch eine zusätzliche 1 bzw. 4 (als Test) verändern. Fächer mit wenigen Noten reagieren stärker.">
      {rows.length ? (
        <ScrollX label="Einfluss der Fächer auf den Gesamtdurchschnitt">
          <table className="w-full min-w-[28rem] text-[14px]">
            <thead>
              <tr className="text-left text-[12.5px] text-ink-3">
                <th className="py-2 font-semibold">Fach</th>
                <th className="py-2 text-right font-semibold">Schnitt</th>
                <th className="py-2 text-right font-semibold">Noten</th>
                <th className="py-2 text-right font-semibold">mit einer 1</th>
                <th className="py-2 text-right font-semibold">mit einer 4</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.subject.id} className="border-t border-line">
                  <td className="py-2">
                    <SubjectName subject={r.subject} />
                  </td>
                  <td className="py-2 text-right tnum">{formatAverage(r.average)}</td>
                  <td className="py-2 text-right tnum text-ink-3">{r.count}</td>
                  <td className="py-2 text-right font-semibold text-good tnum">{r.deltaWithOne ? `−${formatAverage(Math.abs(r.deltaWithOne))}` : '±0,00'}</td>
                  <td className="py-2 text-right font-semibold text-warn tnum">{r.deltaWithFour > 0 ? `+${formatAverage(r.deltaWithFour)}` : r.deltaWithFour < 0 ? `−${formatAverage(Math.abs(r.deltaWithFour))}` : '±0,00'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollX>
      ) : (
        <p className="text-[13.5px] text-ink-3">Keine belegten Fächer gefunden.</p>
      )}
    </Card>
  );
}

export function Simulator({ scope }: { scope: GradeScope }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <RequiredSection scope={scope} />
      <WhatIfSection scope={scope} />
      <HowManySection scope={scope} />
      <InfluenceSection scope={scope} />
    </div>
  );
}
