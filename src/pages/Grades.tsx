import { useMemo, useState, type ReactNode } from 'react';
import { NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Calculator, ChartColumn, Download, GraduationCap, LayoutGrid, Plus, Printer, Rows3, Search, TrendingDown, TrendingUp } from 'lucide-react';
import { ASSESSMENT_LABEL, ASSESSMENT_TYPES } from '../domain/constants';
import { formatDate, formatMonthShort, monthKey } from '../domain/dates';
import {
  averageForTypes,
  bestAndWorst,
  computeSubjectStats,
  countedGrades,
  effectiveWeight,
  formatAverage,
  formatNumber,
  gradeDistribution,
  overallAverage,
  percentOf,
  plainOverall,
  runningAverage,
  sortGradesByDate,
  termLabel,
  weightedMean,
  yearOverallAverage,
  termsOfYear,
  type SubjectStat,
} from '../domain/grades';
import type { AssessmentType, Grade } from '../domain/types';
import { useStore } from '../data/store';
import { useDerived, useDocumentTitle } from '../lib/hooks';
import { cn } from '../lib/cn';
import { exportGradesCsv } from '../lib/files';
import { openDialog } from '../components/forms/dialogs';
import { PageHeader } from '../components/layout/AppShell';
import { GradesPrint } from '../components/print/PrintViews';
import { Badge, Button, Card, EmptyState, Input, Select } from '../components/ui/primitives';
import { AverageValue, GradeBadge, SortableTable, SubjectIcon, SubjectName, type Column } from '../components/ui/bits';
import { AverageBars, AverageLineChart, ChartFrame, CountBars, GradeTrendChart } from '../components/charts/Charts';
import { Sparkline } from '../components/charts/Sparkline';
import { ScopeSelect, scopeGrades, scopeLabel, useGradeScope, type GradeScope } from '../components/grades/ScopeSelect';
import { Simulator } from '../components/grades/Simulator';

const TABS = [
  { to: '/noten', label: 'Übersicht', icon: LayoutGrid, end: true },
  { to: '/noten/alle', label: 'Alle Noten', icon: Rows3 },
  { to: '/noten/diagramme', label: 'Diagramme', icon: ChartColumn },
  { to: '/noten/simulator', label: 'Notenrechner', icon: Calculator },
];

function Tabs() {
  const { search } = useLocation();
  return (
    <nav className="no-print -mx-4 mb-6 flex gap-1 overflow-x-auto border-b border-line px-4 no-scrollbar sm:mx-0 sm:px-0" aria-label="Notenbereiche">
      {TABS.map((t) => (
        <NavLink
          key={t.to}
          to={{ pathname: t.to, search }}
          end={t.end}
          className={({ isActive }) => cn('-mb-px inline-flex h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-[14px] font-semibold transition-colors', isActive ? 'border-accent text-ink' : 'border-transparent text-ink-3 hover:text-ink')}
        >
          <t.icon className="size-4" aria-hidden />
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}

export function useScopedStats(scope: GradeScope) {
  const data = useStore((s) => s.data);
  return useMemo(() => {
    const grades = scopeGrades(data.grades, scope, data.settings.terms);
    const stats = computeSubjectStats(data.subjects, grades, data.settings.grading);
    return { grades, stats };
  }, [data.grades, data.subjects, data.settings.grading, data.settings.terms, scope]);
}

function StatTile({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl border border-line bg-surface px-4 py-3">
      <div className="truncate text-[12.5px] font-medium text-ink-3">{label}</div>
      <div className="mt-1 text-[22px] font-semibold leading-tight">{value}</div>
      {sub && <div className="mt-0.5 truncate text-[12.5px] text-ink-3">{sub}</div>}
    </div>
  );
}

function SubjectCard({ s, onClick }: { s: SubjectStat; onClick: () => void }) {
  const values = useMemo(() => {
    const out: number[] = [];
    let sum = 0;
    s.grades.forEach((g, i) => {
      sum += g.value;
      out.push(sum / (i + 1));
    });
    return out;
  }, [s.grades]);
  return (
    <button type="button" onClick={onClick} className="group flex min-w-0 flex-col rounded-[20px] border border-line bg-surface p-4 text-left transition-[border-color,transform] hover:border-line-strong active:scale-[0.99]">
      <div className="flex items-center gap-3">
        <SubjectIcon subject={s.subject} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold">{s.subject.name}</div>
          <div className="text-[12.5px] text-ink-3">{s.count === 0 ? 'Noch keine Noten' : `${s.count} ${s.count === 1 ? 'Note' : 'Noten'}`}</div>
        </div>
        {!s.counted && <Badge>nicht belegt</Badge>}
      </div>
      <div className="mt-4 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <div>
            <AverageValue value={s.average} className="text-[28px] leading-none" />
          </div>
          {s.lastChange != null && Math.abs(s.lastChange) >= 0.005 && (
            <div className={cn('mt-1.5 flex items-center gap-1 text-[12.5px] font-semibold', s.lastChange < 0 ? 'text-good' : 'text-warn')}>
              {s.lastChange < 0 ? <TrendingUp className="size-3.5" aria-hidden /> : <TrendingDown className="size-3.5" aria-hidden />}
              {s.lastChange < 0 ? 'besser' : 'schlechter'} um {formatAverage(Math.abs(s.lastChange))}
            </div>
          )}
          {s.subject.target != null && <div className="mt-1 text-[12.5px] text-ink-3">Ziel {formatAverage(s.subject.target)}</div>}
        </div>
        <Sparkline values={values} className="opacity-80 transition-opacity group-hover:opacity-100" label={`Verlauf ${s.subject.name}`} />
      </div>
    </button>
  );
}

function Overview({ scope }: { scope: GradeScope }) {
  const data = useStore((s) => s.data);
  const d = useDerived();
  const navigate = useNavigate();
  const { grades, stats } = useScopedStats(scope);
  const g = data.settings.grading;
  const overall = overallAverage(stats, g);
  const pooled = overallAverage(stats, g, 'grades');
  const plain = plainOverall(stats);
  const counted = countedGrades(stats);
  const { best, worst } = bestAndWorst(counted);
  const yearTerms = scope.kind === 'year' ? termsOfYear(data.settings.terms, scope.schoolYear) : d.yearTerms;
  const yearAvg = yearTerms.length ? yearOverallAverage(data.subjects, data.grades, yearTerms, g) : null;
  const enrolled = stats.filter((s) => s.counted).sort((a, b) => a.subject.order - b.subject.order);
  const others = stats.filter((s) => !s.counted && s.count > 0 && s.subject.graded);
  const languageUnset = data.settings.groups.language == null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="col-span-2 rounded-[20px] border border-line bg-surface p-5">
          <div className="text-[13px] font-semibold text-ink-3">Gesamtdurchschnitt</div>
          <div className="mt-1 flex items-baseline gap-3">
            <span className="text-[48px] font-semibold leading-none">{formatAverage(overall)}</span>
            <span className="text-[13px] text-ink-3">{g.overallMode === 'subjects' ? 'aus den Fachdurchschnitten' : 'über alle Einzelnoten'}</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-ink-3">
            <span>
              Gewichtet über alle Noten: <strong className="text-ink">{formatAverage(pooled)}</strong>
            </span>
            <span>
              Ungewichtet: <strong className="text-ink">{formatAverage(plain)}</strong>
            </span>
            <span>
              Schuljahr ({g.yearMode === 'combined' ? 'alle Noten' : 'Halbjahre gewichtet'}): <strong className="text-ink">{formatAverage(yearAvg)}</strong>
            </span>
          </div>
        </div>
        <StatTile label="Noten gesamt" value={counted.length} sub={`${grades.length - counted.length ? `+${grades.length - counted.length} in nicht belegten Fächern` : scopeLabel(scope, data.settings.terms)}`} />
        <StatTile label="Beste / schlechteste Note" value={best ? `${best.raw} / ${worst?.raw}` : '–'} sub={best ? `${d.subjectName(best.subjectId)} / ${d.subjectName(worst?.subjectId)}` : undefined} />
        <StatTile label="Klassenarbeiten" value={formatAverage(averageForTypes(stats, ['klassenarbeit'], g))} />
        <StatTile label="Tests" value={formatAverage(averageForTypes(stats, ['test'], g))} />
        <StatTile label="Mündliche Leistungen" value={formatAverage(averageForTypes(stats, ['muendlich'], g))} />
        <StatTile label="Übrige Leistungen" value={formatAverage(averageForTypes(stats, ['vortrag', 'praesentation', 'projekt', 'hausaufgabe', 'praktisch', 'sonstige'], g))} />
      </div>

      {languageUnset && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-accent-soft px-4 py-3 text-[14px]">
          <span className="flex-1">Wähle deine Fremdsprache, damit nur dein Sprachfach in den Durchschnitt einfließt.</span>
          <Button size="sm" variant="secondary" onClick={() => navigate('/einstellungen#kurse')}>
            Fremdsprache wählen
          </Button>
        </div>
      )}

      <section aria-labelledby="subjects-title">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="subjects-title" className="text-[15px] font-semibold">
            Fächer
          </h2>
          <Button size="sm" variant="ghost" icon={Plus} onClick={() => openDialog({ kind: 'subject' })}>
            Fach hinzufügen
          </Button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {enrolled.map((s) => (
            <SubjectCard key={s.subject.id} s={s} onClick={() => navigate(`/noten/fach/${s.subject.id}`)} />
          ))}
        </div>
        {others.length > 0 && (
          <>
            <h3 className="mb-3 mt-6 text-[14px] font-semibold text-ink-3">Nicht belegt, aber mit Noten (zählen nicht)</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {others.map((s) => (
                <SubjectCard key={s.subject.id} s={s} onClick={() => navigate(`/noten/fach/${s.subject.id}`)} />
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function AllGrades({ scope }: { scope: GradeScope }) {
  const data = useStore((s) => s.data);
  const d = useDerived();
  const { grades } = useScopedStats(scope);
  const [subject, setSubject] = useState('');
  const [type, setType] = useState<AssessmentType | ''>('');
  const [q, setQ] = useState('');
  const terms = new Map(data.settings.terms.map((t) => [t.id, t]));
  const rows = grades.filter((g) => (!subject || g.subjectId === subject) && (!type || g.type === type) && (!q || `${g.title} ${g.topic ?? ''} ${g.note ?? ''}`.toLowerCase().includes(q.toLowerCase())));
  const columns: Column<Grade>[] = [
    { key: 'date', header: 'Datum', cell: (g) => <span className="tnum">{formatDate(g.date)}</span>, sortValue: (g) => g.date + g.createdAt },
    { key: 'subject', header: 'Fach', cell: (g) => <SubjectName subject={d.subjectMap.get(g.subjectId)} />, sortValue: (g) => d.subjectName(g.subjectId) },
    { key: 'value', header: 'Note', cell: (g) => <GradeBadge value={g.value} raw={g.raw} size="sm" />, sortValue: (g) => g.value, align: 'center' },
    { key: 'type', header: 'Art', cell: (g) => ASSESSMENT_LABEL[g.type], sortValue: (g) => ASSESSMENT_LABEL[g.type] },
    { key: 'title', header: 'Titel', cell: (g) => <span className="block max-w-[16rem] truncate">{g.title}{g.topic ? <span className="text-ink-3"> – {g.topic}</span> : null}</span>, sortValue: (g) => g.title },
    {
      key: 'weight',
      header: 'Gewicht',
      cell: (g) => <span className={cn('tnum', g.weight == null && 'text-ink-3')}>{formatNumber(effectiveWeight(g, d.subjectMap.get(g.subjectId), data.settings.grading.typeWeights), 1)}×</span>,
      sortValue: (g) => effectiveWeight(g, d.subjectMap.get(g.subjectId), data.settings.grading.typeWeights),
      align: 'right',
    },
    { key: 'points', header: 'Punkte', cell: (g) => (g.points != null && g.maxPoints ? <span className="tnum">{formatNumber(g.points, g.points % 1 ? 1 : 0)}/{formatNumber(g.maxPoints, 0)} <span className="text-ink-3">({formatNumber(percentOf(g.points, g.maxPoints) ?? 0, 0)} %)</span></span> : <span className="text-ink-3">–</span>), align: 'right' },
    { key: 'term', header: 'Halbjahr', cell: (g) => <span className="text-ink-3">{termLabel(terms.get(g.termId) ?? null, true)}</span>, sortValue: (g) => g.termId },
  ];
  return (
    <Card>
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
          <Input aria-label="Noten durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Titel, Thema, Bemerkung …" className="h-9 pl-9" />
        </div>
        <Select aria-label="Fach filtern" value={subject} onChange={(e) => setSubject(e.target.value)} className="h-9 w-auto">
          <option value="">Alle Fächer</option>
          {data.subjects
            .filter((s) => s.graded)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </Select>
        <Select aria-label="Leistungsart filtern" value={type} onChange={(e) => setType(e.target.value as AssessmentType | '')} className="h-9 w-auto">
          <option value="">Alle Leistungsarten</option>
          {ASSESSMENT_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </Select>
        <Button size="sm" variant="secondary" icon={Download} onClick={exportGradesCsv}>
          CSV
        </Button>
      </div>
      <SortableTable
        rows={rows}
        columns={columns}
        rowKey={(g) => g.id}
        initialSort={{ key: 'date', dir: 'desc' }}
        onRowClick={(g) => openDialog({ kind: 'grade', grade: g })}
        caption="Alle Noten"
        empty={
          <EmptyState icon={GraduationCap} title={grades.length ? 'Keine Noten passen zum Filter' : 'Noch keine Noten'} action={<Button variant="primary" icon={Plus} onClick={() => openDialog({ kind: 'grade' })}>Note eintragen</Button>}>
            {grades.length ? 'Passe Suche oder Filter an.' : 'Trage deine erste Note ein – Durchschnitte werden automatisch berechnet.'}
          </EmptyState>
        }
      />
    </Card>
  );
}

function ChartsTab({ scope }: { scope: GradeScope }) {
  const data = useStore((s) => s.data);
  const d = useDerived();
  const g = data.settings.grading;
  const { grades, stats } = useScopedStats(scope);
  const [subjectFilter, setSubjectFilter] = useState('');
  const counted = stats.filter((s) => s.counted);
  const trendGrades = subjectFilter ? grades.filter((x) => x.subjectId === subjectFilter) : grades;
  const trend = useMemo(() => runningAverage(trendGrades, data.subjects, g), [trendGrades, data.subjects, g]);
  const trendPoints = trend.map((t, i) => ({ x: `${t.date}#${i}`, label: formatDate(t.date, 'dayMonth'), average: t.average, grade: t.grade.value, detail: `${d.subjectName(t.grade.subjectId)}: ${t.grade.raw}` }));
  const rated = counted.filter((s) => s.average != null).sort((a, b) => (a.average as number) - (b.average as number));
  const countedAll = countedGrades(stats);
  const dist = gradeDistribution(countedAll);

  const months = useMemo(() => {
    const map = new Map<string, Grade[]>();
    for (const x of sortGradesByDate(countedAll)) {
      const k = monthKey(x.date);
      map.set(k, [...(map.get(k) ?? []), x]);
    }
    return [...map.entries()].map(([k, list]) => ({ x: formatMonthShort(k), value: weightedMean(list.map((gr) => ({ value: gr.value, weight: effectiveWeight(gr, d.subjectMap.get(gr.subjectId), g.typeWeights) }))), count: list.length }));
  }, [countedAll, d.subjectMap, g.typeWeights]);

  const perTerm = data.settings.terms
    .map((t) => {
      const st = computeSubjectStats(data.subjects, data.grades.filter((x) => x.termId === t.id), g);
      return { x: termLabel(t, true), value: overallAverage(st, g), count: st.reduce((a, s) => a + (s.counted ? s.count : 0), 0) };
    })
    .filter((p) => p.count > 0);

  const compare = rated
    .map((s) => ({ label: s.subject.name, value: s.average, ka: averageForTypes([s], ['klassenarbeit'], g), test: averageForTypes([s], ['test'], g) }))
    .filter((r) => r.ka != null || r.test != null);

  const changes = counted
    .filter((s) => s.grades.length >= 2)
    .map((s) => {
      const half = Math.floor(s.grades.length / 2);
      const first = weightedMean(s.grades.slice(0, half).map((x) => ({ value: x.value, weight: effectiveWeight(x, s.subject, g.typeWeights) })));
      const second = weightedMean(s.grades.slice(half).map((x) => ({ value: x.value, weight: effectiveWeight(x, s.subject, g.typeWeights) })));
      return { s, first, second, delta: first != null && second != null ? second - first : null };
    })
    .filter((x) => x.delta != null)
    .sort((a, b) => (a.delta as number) - (b.delta as number));

  const emptyGrades = !countedAll.length ? { title: 'Noch keine Noten im gewählten Zeitraum', text: 'Diagramme zeigen ausschließlich deine eingetragenen Noten.' } : null;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <ChartFrame
        className="lg:col-span-2"
        title="Notenentwicklung im Zeitverlauf"
        description="Linie: laufender Durchschnitt · Punkte: einzelne Noten · 1 steht oben, weil kleinere Noten besser sind."
        height={280}
        empty={trendPoints.length ? null : emptyGrades ?? { title: 'Keine Noten für dieses Fach' }}
        action={
          <Select aria-label="Fach für Verlauf" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)} className="h-8 w-auto text-[13px]">
            <option value="">Alle Fächer</option>
            {counted.map((s) => (
              <option key={s.subject.id} value={s.subject.id}>
                {s.subject.name}
              </option>
            ))}
          </Select>
        }
        table={{ columns: ['Datum', 'Fach', 'Note', 'Durchschnitt danach'], rows: trend.map((t) => [formatDate(t.date), d.subjectName(t.grade.subjectId), t.grade.raw, formatAverage(t.average)]) }}
      >
        <GradeTrendChart points={trendPoints} avgLabel={subjectFilter ? 'Fachdurchschnitt' : 'Gesamtdurchschnitt'} />
      </ChartFrame>

      <ChartFrame
        title="Durchschnitt pro Fach"
        description="Längere Balken bedeuten einen besseren Durchschnitt. Oben das beste, unten das schwächste Fach."
        height={Math.max(160, rated.length * 32 + 40)}
        empty={rated.length ? null : emptyGrades}
        table={{ columns: ['Fach', 'Durchschnitt', 'Noten'], rows: rated.map((s) => [s.subject.name, formatAverage(s.average), s.count]) }}
      >
        <AverageBars rows={rated.map((s) => ({ label: s.subject.name, value: s.average, count: s.count }))} />
      </ChartFrame>

      <ChartFrame title="Verteilung der Noten" description="Anzahl je Note (Plus/Minus-Noten zur nächsten ganzen Note gerundet)." empty={emptyGrades} table={{ columns: ['Note', 'Anzahl'], rows: dist.map((x) => [x.grade, x.count]) }}>
        <CountBars rows={dist.map((x) => ({ label: String(x.grade), count: x.count, detail: `Note ${x.grade}` }))} />
      </ChartFrame>

      <ChartFrame title="Entwicklung pro Monat" description="Gewichteter Durchschnitt aller Noten eines Monats." empty={months.length ? null : emptyGrades} table={{ columns: ['Monat', 'Durchschnitt', 'Noten'], rows: months.map((m) => [m.x, formatAverage(m.value), m.count]) }}>
        <AverageLineChart points={months} />
      </ChartFrame>

      <ChartFrame title="Entwicklung pro Halbjahr" description="Gesamtdurchschnitt je Halbjahr (unabhängig vom gewählten Zeitraum)." empty={perTerm.length ? null : { title: 'Noch keine Noten in einem Halbjahr' }} table={{ columns: ['Halbjahr', 'Durchschnitt', 'Noten'], rows: perTerm.map((p) => [p.x, formatAverage(p.value), p.count]) }}>
        <AverageLineChart points={perTerm} />
      </ChartFrame>

      <ChartFrame
        className="lg:col-span-2"
        title="Klassenarbeiten und Tests im Vergleich"
        description="Durchschnitt je Fach – längere Balken sind besser."
        height={Math.max(160, compare.length * 44 + 40)}
        empty={compare.length ? null : { title: 'Noch keine Klassenarbeiten oder Tests', text: 'Sobald Noten dieser Leistungsarten vorliegen, erscheint der Vergleich.' }}
        table={{ columns: ['Fach', 'Klassenarbeiten', 'Tests'], rows: compare.map((r) => [r.label, formatAverage(r.ka), formatAverage(r.test)]) }}
      >
        <div className="mb-2 flex gap-4 px-2 text-[12.5px] text-ink-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: 'var(--series-1)' }} /> Klassenarbeiten
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: 'var(--series-2)' }} /> Tests
          </span>
        </div>
        <AverageBars
          rows={compare}
          series={[
            { key: 'kaScore', label: 'Klassenarbeiten', color: 'var(--series-1)', get: (r) => (r as unknown as { ka: number | null }).ka },
            { key: 'testScore', label: 'Tests', color: 'var(--series-2)', get: (r) => (r as unknown as { test: number | null }).test },
          ]}
        />
      </ChartFrame>

      <Card className="lg:col-span-2" title="Verbesserung oder Verschlechterung je Fach" description="Vergleich der ersten mit der zweiten Hälfte deiner Noten im gewählten Zeitraum.">
        {changes.length ? (
          <ul className="divide-y divide-line">
            {changes.map(({ s, first, second, delta }) => (
              <li key={s.subject.id} className="flex items-center gap-3 py-2.5">
                <SubjectName subject={s.subject} className="w-40 shrink-0 text-[14px] font-semibold" />
                <span className="text-[13px] text-ink-3 tnum">
                  {formatAverage(first)} → {formatAverage(second)}
                </span>
                <span className={cn('ml-auto inline-flex items-center gap-1 text-[13px] font-semibold', (delta as number) < 0 ? 'text-good' : (delta as number) > 0 ? 'text-warn' : 'text-ink-3')}>
                  {(delta as number) < 0 ? <TrendingUp className="size-4" aria-hidden /> : (delta as number) > 0 ? <TrendingDown className="size-4" aria-hidden /> : null}
                  {(delta as number) < 0 ? 'verbessert' : (delta as number) > 0 ? 'verschlechtert' : 'unverändert'} {delta ? `um ${formatAverage(Math.abs(delta))}` : ''}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState compact icon={TrendingUp} title="Mindestens zwei Noten pro Fach nötig" />
        )}
      </Card>
    </div>
  );
}

export default function Grades() {
  useDocumentTitle('Noten');
  const d = useDerived();
  const terms = useStore((s) => s.data.settings.terms);
  const [scope, setScope] = useGradeScope(d.currentTerm);
  return (
    <div>
      <PageHeader
        className="no-print"
        title="Noten"
        description="Deutsches Notensystem 1–6: kleinere Werte sind besser. Durchschnitte werden ungerundet berechnet und mit zwei Nachkommastellen angezeigt."
        actions={
          <>
            <ScopeSelect scope={scope} onChange={setScope} terms={terms} />
            <Button icon={Printer} onClick={() => window.print()}>
              Drucken
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => openDialog({ kind: 'grade' })}>
              Note eintragen
            </Button>
          </>
        }
      />
      <div className="no-print">
        <Tabs />
        <Routes>
          <Route index element={<Overview scope={scope} />} />
          <Route path="alle" element={<AllGrades scope={scope} />} />
          <Route path="diagramme" element={<ChartsTab scope={scope} />} />
          <Route path="simulator" element={<Simulator scope={scope} />} />
        </Routes>
      </div>
      <GradesPrint scope={scope} />
    </div>
  );
}
