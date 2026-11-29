import { useMemo, useState, type ReactNode } from 'react';
import { Award, Clock, Target } from 'lucide-react';
import { CARD_CATEGORIES, CARD_CATEGORY_LABEL } from '../domain/constants';
import { cardsPerMonth, countBy } from '../domain/cards';
import { formatDate, formatMonthShort, isoTimestampToDate } from '../domain/dates';
import { computeSubjectStats, countedGrades, formatAverage, gradeDistribution, overallAverage, runningAverage } from '../domain/grades';
import { goalProgress, ACHIEVEMENTS } from '../domain/goals';
import { examProgress, gradeForExam, homeworkStats } from '../domain/planner';
import { RANGE_OPTIONS, inRange, rangeFor, type RangeKey } from '../domain/stats';
import { weeklyTimeBySubject } from '../domain/timetable';
import type { YellowCard } from '../domain/types';
import { useStore } from '../data/store';
import { useDerived, useDocumentTitle } from '../lib/hooks';
import { PageHeader } from '../components/layout/AppShell';
import { Card, Field, Input, ProgressBar, ProgressRing, Select } from '../components/ui/primitives';
import { GradeBadge, SubjectName } from '../components/ui/bits';
import { AverageBars, ChartFrame, CountBars, Donut, GradeTrendChart, SERIES } from '../components/charts/Charts';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="pt-2 text-[17px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export default function Statistics() {
  useDocumentTitle('Statistiken');
  const data = useStore((s) => s.data);
  const d = useDerived();
  const [key, setKey] = useState<RangeKey>('term');
  const [custom, setCustom] = useState({ from: '', to: d.today });
  const range = rangeFor(key, d.today, data.settings.terms, d.currentTerm, custom);
  const g = data.settings.grading;

  const grades = useMemo(() => data.grades.filter((x) => inRange(x.date, range)), [data.grades, range]);
  const stats = useMemo(() => computeSubjectStats(data.subjects, grades, g), [data.subjects, grades, g]);
  const counted = countedGrades(stats);
  const overall = overallAverage(stats, g);
  const trend = useMemo(() => runningAverage(grades, data.subjects, g), [grades, data.subjects, g]);
  const rated = stats.filter((s) => s.counted && s.average != null).sort((a, b) => (a.average as number) - (b.average as number));
  const dist = gradeDistribution(counted);

  const cards = data.cards.filter((c) => inRange(c.date, range));
  const catIndex = new Map(CARD_CATEGORIES.map((c, i) => [c.id, i]));
  const byCat = countBy(cards, (c) => c.category).map((r) => ({ key: r.key, label: CARD_CATEGORY_LABEL[r.key as YellowCard['category']], value: r.count, color: SERIES[catIndex.get(r.key as YellowCard['category']) ?? 7] }));
  const cardMonths = cardsPerMonth(cards).map((m) => ({ label: formatMonthShort(m.month), count: m.count }));

  const jokers = data.jokers.filter((j) => !j.revokedAt && inRange(j.usedAt, range));
  const homework = data.homework.filter((h) => inRange(h.dueDate, range));
  const hwStats = homeworkStats(homework, d.today);
  const exams = data.exams.filter((e) => inRange(e.date, range));
  const examResults = exams.map((e) => ({ e, grade: gradeForExam(e.id, data.grades) })).filter((x) => x.grade);
  const examAvg = examResults.length ? examResults.reduce((a, x) => a + (x.grade?.value ?? 0), 0) / examResults.length : null;
  const timeRows = weeklyTimeBySubject(d.timetable);
  const goals = data.goals.filter((x) => !x.archived);
  const achievedGoals = goals.filter((x) => x.achievedAt || goalProgress(x, d.goalContext).achieved);
  const earned = data.achievements.filter((a) => inRange(isoTimestampToDate(a.earnedAt), range));

  const empty = (n: number, title = 'Keine Daten im gewählten Zeitraum') => (n ? null : { title, text: 'Statistiken basieren ausschließlich auf deinen gespeicherten Einträgen.' });

  return (
    <div>
      <PageHeader title="Statistiken" description={`Auswertung aller Bereiche für: ${range.label}.`} />
      <div className="no-print mb-6 flex flex-wrap items-end gap-3">
        <Field label="Zeitraum" htmlFor="st-range">
          <Select id="st-range" value={key} onChange={(e) => setKey(e.target.value as RangeKey)} className="h-10 min-w-[14rem]">
            {RANGE_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        {key === 'custom' && (
          <>
            <Field label="Von" htmlFor="st-from">
              <Input id="st-from" type="date" value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
            </Field>
            <Field label="Bis" htmlFor="st-to">
              <Input id="st-to" type="date" value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
            </Field>
          </>
        )}
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[
          ['Durchschnitt', formatAverage(overall)],
          ['Noten', counted.length],
          ['Gelbe Karten', cards.length],
          ['Joker eingesetzt', jokers.length],
          ['Hausaufgaben erledigt', hwStats.total ? `${Math.round((hwStats.completionRate ?? 0) * 100)} %` : '–'],
          ['Ziele erreicht', `${achievedGoals.length}/${goals.length}`],
        ].map(([l, v]) => (
          <div key={l as string} className="rounded-2xl border border-line bg-surface px-4 py-3">
            <div className="text-[12.5px] font-medium text-ink-3">{l}</div>
            <div className="mt-1 text-[22px] font-semibold">{v}</div>
          </div>
        ))}
      </div>

      <div className="space-y-6">
        <Section title="Noten">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartFrame
              className="lg:col-span-2"
              title="Notenentwicklung"
              description="Laufender Gesamtdurchschnitt und Einzelnoten (1 oben)."
              height={260}
              empty={empty(trend.length)}
              table={{ columns: ['Datum', 'Fach', 'Note', 'Durchschnitt'], rows: trend.map((t) => [formatDate(t.date), d.subjectName(t.grade.subjectId), t.grade.raw, formatAverage(t.average)]) }}
            >
              <GradeTrendChart points={trend.map((t, i) => ({ x: `${t.date}#${i}`, label: formatDate(t.date, 'dayMonth'), average: t.average, grade: t.grade.value, detail: `${d.subjectName(t.grade.subjectId)}: ${t.grade.raw}` }))} />
            </ChartFrame>
            <ChartFrame title="Fächerdurchschnitte" description="Längere Balken = besserer Durchschnitt." height={Math.max(160, rated.length * 32 + 40)} empty={empty(rated.length)} table={{ columns: ['Fach', 'Durchschnitt', 'Noten'], rows: rated.map((s) => [s.subject.name, formatAverage(s.average), s.count]) }}>
              <AverageBars rows={rated.map((s) => ({ label: s.subject.name, value: s.average, count: s.count }))} />
            </ChartFrame>
            <ChartFrame title="Notenverteilung" empty={empty(counted.length)} table={{ columns: ['Note', 'Anzahl'], rows: dist.map((x) => [x.grade, x.count]) }}>
              <CountBars rows={dist.map((x) => ({ label: String(x.grade), count: x.count, detail: `Note ${x.grade}` }))} />
            </ChartFrame>
          </div>
        </Section>

        <Section title="Gelbe Karten & Joker">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <ChartFrame title="Entwicklung gelber Karten" description="Karten pro Monat." empty={empty(cards.length, 'Keine gelben Karten im Zeitraum')} table={{ columns: ['Monat', 'Anzahl'], rows: cardMonths.map((m) => [m.label, m.count]) }}>
              <CountBars rows={cardMonths} color="var(--c-warn)" />
            </ChartFrame>
            <ChartFrame title="Regelverstoß-Kategorien" height={200} empty={empty(cards.length, 'Keine gelben Karten im Zeitraum')} table={{ columns: ['Kategorie', 'Anzahl'], rows: byCat.map((c) => [c.label, c.value]) }}>
              <Donut rows={byCat} centerLabel="Karten" />
            </ChartFrame>
            <Card title="Joker-Nutzung" description="Eingesetzte Joker im Zeitraum.">
              <div className="grid grid-cols-2 gap-3">
                {(['klassenarbeit', 'test'] as const).map((t) => (
                  <div key={t} className="rounded-2xl bg-sunken p-3">
                    <div className="text-[12.5px] text-ink-3">{t === 'test' ? 'Test' : 'Klassenarbeit'}</div>
                    <div className="text-[26px] font-semibold">{jokers.filter((j) => j.type === t).length}</div>
                  </div>
                ))}
              </div>
              {jokers.length > 0 && (
                <ul className="mt-3 space-y-1 text-[13px]">
                  {jokers.map((j) => (
                    <li key={j.id} className="flex justify-between gap-2">
                      <SubjectName subject={d.subjectMap.get(j.subjectId)} />
                      <span className="text-ink-3">{formatDate(j.usedAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </Section>

        <Section title="Hausaufgaben & Prüfungen">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card title="Hausaufgaben-Erledigungsquote" description="Aufgaben mit Abgabedatum im Zeitraum.">
              {hwStats.total ? (
                <div className="flex items-center gap-4">
                  <ProgressRing value={hwStats.completionRate ?? 0} size={96} stroke={9} color="var(--c-good)">
                    <span className="text-[18px] font-semibold">{Math.round((hwStats.completionRate ?? 0) * 100)}%</span>
                  </ProgressRing>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[13.5px]">
                    <dt className="text-ink-3">Erledigt</dt>
                    <dd className="font-semibold">{hwStats.done}</dd>
                    <dt className="text-ink-3">Offen</dt>
                    <dd className="font-semibold">{hwStats.open + hwStats.inProgress}</dd>
                    <dt className="text-ink-3">Überfällig</dt>
                    <dd className="font-semibold">{hwStats.overdue}</dd>
                    <dt className="text-ink-3">Rechtzeitig</dt>
                    <dd className="font-semibold">{hwStats.onTimeRate != null ? `${Math.round(hwStats.onTimeRate * 100)} %` : '–'}</dd>
                  </dl>
                </div>
              ) : (
                <p className="text-[13.5px] text-ink-3">Keine Hausaufgaben im Zeitraum.</p>
              )}
            </Card>
            <Card title="Prüfungsleistungen" description={examAvg != null ? `Durchschnitt der Prüfungsnoten: ${formatAverage(examAvg)}` : 'Noten aus Klassenarbeiten und Tests im Zeitraum.'}>
              {examResults.length ? (
                <ul className="space-y-2 text-[13.5px]">
                  {examResults.map(({ e, grade }) => (
                    <li key={e.id} className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate">{e.title}</span>
                      {e.targetGrade != null && <span className="text-[12px] text-ink-3">Ziel {e.targetGrade}</span>}
                      {grade && <GradeBadge value={grade.value} raw={grade.raw} size="sm" />}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13.5px] text-ink-3">Noch keine übernommenen Prüfungsnoten im Zeitraum.</p>
              )}
            </Card>
            <Card title="Lernfortschritt" description="Vorbereitung auf Prüfungen im Zeitraum.">
              {exams.length ? (
                <ul className="space-y-2.5">
                  {exams.map((e) => (
                    <li key={e.id}>
                      <div className="flex justify-between gap-2 text-[13.5px]">
                        <span className="truncate">{e.title}</span>
                        <span className="text-ink-3 tnum">{Math.round(examProgress(e) * 100)} %</span>
                      </div>
                      <ProgressBar value={examProgress(e)} thin className="mt-1" label={`Lernfortschritt ${e.title}`} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13.5px] text-ink-3">Keine Prüfungen im Zeitraum.</p>
              )}
            </Card>
          </div>
        </Section>

        <Section title="Unterricht & Ziele">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartFrame
              title="Unterrichtszeit pro Fach"
              description="Minuten pro Woche in deinem persönlichen Plan, soweit Uhrzeiten bekannt sind."
              height={Math.max(160, timeRows.length * 30 + 40)}
              empty={timeRows.length ? null : { title: 'Kein Stundenplan vorhanden' }}
              table={{ columns: ['Fach', 'Stunden', 'Minuten/Woche', 'ohne Uhrzeit'], rows: timeRows.map((r) => [r.label, r.lessons, r.minutes, r.unknownLessons]) }}
            >
              <div className="space-y-2 overflow-y-auto pr-1" style={{ maxHeight: '100%' }}>
                {timeRows.map((r) => {
                  const max = Math.max(...timeRows.map((x) => x.minutes), 1);
                  return (
                    <div key={r.label} className="flex items-center gap-3 text-[13px]">
                      <span className="w-36 shrink-0 truncate text-ink-2">{r.label}</span>
                      <span className="h-3 flex-1 overflow-hidden rounded-r bg-transparent">
                        <span className="block h-full rounded-r-[4px]" style={{ width: `${(r.minutes / max) * 100}%`, background: (r.subjectId && d.subjectMap.get(r.subjectId)?.color) || 'var(--c-ink-3)' }} />
                      </span>
                      <span className="w-24 shrink-0 text-right tnum">
                        {r.minutes} Min.{r.unknownLessons ? ` +${r.unknownLessons}?` : ''}
                      </span>
                    </div>
                  );
                })}
                {timeRows.some((r) => r.unknownLessons) && (
                  <p className="flex items-center gap-1.5 pt-1 text-[12px] text-ink-3">
                    <Clock className="size-3.5" aria-hidden /> „+1?“ = Stunden ohne bekannte Uhrzeit (0. Block)
                  </p>
                )}
              </div>
            </ChartFrame>
            <Card title="Erreichte persönliche Ziele">
              {goals.length ? (
                <ul className="space-y-3">
                  {goals.map((goal) => {
                    const p = goalProgress(goal, d.goalContext);
                    return (
                      <li key={goal.id}>
                        <div className="flex justify-between gap-2 text-[13.5px]">
                          <span className="inline-flex items-center gap-2 truncate font-medium">
                            <Target className="size-4 text-ink-3" aria-hidden />
                            {goal.title}
                          </span>
                          <span className="shrink-0 text-ink-3">{p.achieved || goal.achievedAt ? 'Erreicht' : `${Math.round(p.ratio * 100)} %`}</span>
                        </div>
                        <ProgressBar value={p.ratio} thin className="mt-1" color={p.achieved ? 'var(--c-good)' : undefined} label={goal.title} />
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-[13.5px] text-ink-3">Noch keine Ziele angelegt.</p>
              )}
              {earned.length > 0 && (
                <div className="mt-4 border-t border-line pt-3">
                  <h3 className="mb-2 text-[13px] font-semibold text-ink-3">Auszeichnungen im Zeitraum</h3>
                  <ul className="flex flex-wrap gap-2">
                    {earned.map((a) => (
                      <li key={a.id} className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[12.5px] font-semibold text-accent">
                        <Award className="size-3.5" aria-hidden />
                        {ACHIEVEMENTS.find((x) => x.id === a.id)?.title ?? a.id}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          </div>
        </Section>
      </div>
    </div>
  );
}
