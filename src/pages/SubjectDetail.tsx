import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ClipboardList, NotebookPen, Pencil, Plus } from 'lucide-react';
import { ASSESSMENT_LABEL, ASSESSMENT_TYPES, EXAM_TYPE_LABEL } from '../domain/constants';
import { formatDate, relativeDay, weekdayName } from '../domain/dates';
import { averageForTypes, computeSubjectStats, formatAverage, runningAverage, termLabel } from '../domain/grades';
import { weekdaySlots } from '../domain/timetable';
import { useStore } from '../data/store';
import { useDerived, useDocumentTitle } from '../lib/hooks';
import { openDialog } from '../components/forms/dialogs';
import { Badge, Button, Card, EmptyState } from '../components/ui/primitives';
import { AverageValue, GradeBadge, SubjectIcon } from '../components/ui/bits';
import { ChartFrame, GradeTrendChart } from '../components/charts/Charts';
import { Meta } from '../components/timetable/TimetableBits';
import { ScopeSelect, scopeGrades, useGradeScope } from '../components/grades/ScopeSelect';

export default function SubjectDetail() {
  const { id = '' } = useParams();
  const data = useStore((s) => s.data);
  const d = useDerived();
  const subject = data.subjects.find((s) => s.id === id);
  useDocumentTitle(subject?.name ?? 'Fach');
  const [scope, setScope] = useGradeScope(d.currentTerm);
  const grades = useMemo(() => scopeGrades(data.grades, scope, data.settings.terms).filter((g) => g.subjectId === id), [data.grades, scope, data.settings.terms, id]);
  const stat = useMemo(() => (subject ? computeSubjectStats([subject], grades, data.settings.grading)[0] : null), [subject, grades, data.settings.grading]);
  const trend = useMemo(() => (subject ? runningAverage(grades, [{ ...subject, graded: true, enrolled: true, archived: false }], data.settings.grading) : []), [subject, grades, data.settings.grading]);

  if (!subject || !stat) {
    return (
      <EmptyState title="Fach nicht gefunden" action={<Link to="/noten" className="font-semibold text-accent">Zur Notenübersicht</Link>}>
        Möglicherweise wurde es gelöscht.
      </EmptyState>
    );
  }
  const g = data.settings.grading;
  const terms = new Map(data.settings.terms.map((t) => [t.id, t]));
  const lessons: { wd: number; label: string; time: string; teacher: string; room: string }[] = [];
  for (let wd = 1; wd <= 5; wd++) {
    for (const slot of weekdaySlots(wd, d.timetable)) {
      for (const e of slot.entries) {
        if (e.subjectId === id && e.membership !== 'other') lessons.push({ wd, label: slot.period.label, time: slot.period.start ? `${slot.period.start}–${slot.period.end}` : 'Zeit unbekannt', teacher: e.teacher, room: e.room });
      }
    }
  }
  const exams = data.exams.filter((e) => e.subjectId === id && e.date >= d.today).sort((a, b) => a.date.localeCompare(b.date));
  const homework = data.homework.filter((h) => h.subjectId === id && h.status !== 'erledigt').sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const typeAvgs = ASSESSMENT_TYPES.map((t) => ({ t, avg: averageForTypes([{ ...stat, counted: true }], [t.id], g), n: stat.grades.filter((x) => x.type === t.id).length })).filter((x) => x.n > 0);

  return (
    <div>
      <Link to="/noten" className="mb-4 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-ink-3 hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Alle Fächer
      </Link>
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <SubjectIcon subject={subject} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[28px] font-semibold leading-tight md:text-[34px]">{subject.name}</h1>
          <p className="text-[14px] text-ink-3">
            {!subject.enrolled ? 'Nicht belegt – zählt nicht zum Gesamtdurchschnitt' : subject.graded ? 'Belegt und benotet' : 'Unbenoteter Bereich'}
            {subject.archived && ' · archiviert'}
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <ScopeSelect scope={scope} onChange={setScope} terms={data.settings.terms} />
          <Button icon={Pencil} onClick={() => openDialog({ kind: 'subject', subject })}>
            Fach bearbeiten
          </Button>
          <Button variant="primary" icon={Plus} onClick={() => openDialog({ kind: 'grade', defaults: { subjectId: id } })}>
            Note eintragen
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1" title="Durchschnitt">
          <AverageValue value={stat.average} className="text-[48px] leading-none" />
          <dl className="mt-4 grid grid-cols-2 gap-3 text-[13.5px]">
            <div>
              <dt className="text-ink-3">Noten</dt>
              <dd className="font-semibold">{stat.count}</dd>
            </div>
            <div>
              <dt className="text-ink-3">Ungewichtet</dt>
              <dd className="font-semibold">{formatAverage(stat.plainAverage)}</dd>
            </div>
            <div>
              <dt className="text-ink-3">Beste Note</dt>
              <dd className="font-semibold">{stat.best != null ? formatAverage(stat.best, stat.best % 1 ? 2 : 0) : '–'}</dd>
            </div>
            <div>
              <dt className="text-ink-3">Schlechteste Note</dt>
              <dd className="font-semibold">{stat.worst != null ? formatAverage(stat.worst, stat.worst % 1 ? 2 : 0) : '–'}</dd>
            </div>
            {subject.target != null && (
              <div className="col-span-2">
                <dt className="text-ink-3">Persönliches Ziel</dt>
                <dd className="font-semibold">
                  {formatAverage(subject.target)} {stat.average != null && (stat.average <= subject.target ? <Badge tone="good">erreicht</Badge> : <span className="font-normal text-ink-3">– noch {formatAverage(stat.average - subject.target)}</span>)}
                </dd>
              </div>
            )}
          </dl>
          {typeAvgs.length > 0 && (
            <ul className="mt-4 space-y-1 border-t border-line pt-3 text-[13.5px]">
              {typeAvgs.map((x) => (
                <li key={x.t.id} className="flex justify-between">
                  <span className="text-ink-3">
                    {x.t.label} ({x.n})
                  </span>
                  <span className="font-semibold tnum">{formatAverage(x.avg)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <ChartFrame
          className="lg:col-span-2"
          title="Verlauf"
          description="Laufender Fachdurchschnitt und Einzelnoten (1 oben)."
          height={260}
          empty={trend.length ? null : { title: 'Noch keine Noten in diesem Zeitraum' }}
          table={{ columns: ['Datum', 'Note', 'Durchschnitt'], rows: trend.map((t) => [formatDate(t.date), t.grade.raw, formatAverage(t.average)]) }}
        >
          <GradeTrendChart points={trend.map((t, i) => ({ x: `${t.date}#${i}`, label: formatDate(t.date, 'dayMonth'), average: t.average, grade: t.grade.value, detail: `${ASSESSMENT_LABEL[t.grade.type]}: ${t.grade.raw}` }))} avgLabel="Fachdurchschnitt" />
        </ChartFrame>

        <Card className="lg:col-span-2" title="Noten" description={`${grades.length} im gewählten Zeitraum`}>
          {grades.length ? (
            <ul className="-mx-1 divide-y divide-line">
              {[...stat.grades].reverse().map((gr) => (
                <li key={gr.id}>
                  <button type="button" onClick={() => openDialog({ kind: 'grade', grade: gr })} className="flex w-full items-center gap-3 px-1 py-2.5 text-left hover:bg-raised">
                    <GradeBadge value={gr.value} raw={gr.raw} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold">
                        {gr.title}
                        {gr.topic && <span className="font-normal text-ink-3"> – {gr.topic}</span>}
                      </span>
                      <span className="block text-[12.5px] text-ink-3">
                        {ASSESSMENT_LABEL[gr.type]}, {formatDate(gr.date)}, {termLabel(terms.get(gr.termId) ?? null, true)}
                        {gr.weight != null && `, Gewicht ${String(gr.weight).replace('.', ',')}×`}
                      </span>
                    </span>
                    {gr.examId && <Badge tone="accent">aus Prüfung</Badge>}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState compact title="Noch keine Noten" action={<Button size="sm" variant="soft" icon={Plus} onClick={() => openDialog({ kind: 'grade', defaults: { subjectId: id } })}>Note eintragen</Button>} />
          )}
        </Card>

        <div className="space-y-4">
          <Card title="Im Stundenplan">
            {lessons.length ? (
              <ul className="space-y-2 text-[13.5px]">
                {lessons.map((l, i) => (
                  <li key={i} className="flex items-start justify-between gap-2">
                    <span>
                      <span className="font-semibold">{weekdayName(l.wd)}</span>, {l.label}
                      <span className="block text-ink-3 tnum">{l.time}</span>
                    </span>
                    <Meta teacher={l.teacher} room={l.room} className="justify-end" />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13.5px] text-ink-3">Nicht in deinem persönlichen Plan.</p>
            )}
          </Card>
          <Card title="Anstehend">
            {exams.length || homework.length ? (
              <ul className="space-y-2 text-[13.5px]">
                {exams.map((e) => (
                  <li key={e.id}>
                    <button type="button" onClick={() => openDialog({ kind: 'examDetail', examId: e.id })} className="flex w-full items-center gap-2 text-left hover:text-accent">
                      <ClipboardList className="size-4 text-accent" aria-hidden />
                      <span className="flex-1 truncate">
                        {EXAM_TYPE_LABEL[e.type]}: {e.title}
                      </span>
                      <span className="text-ink-3">{relativeDay(e.date, d.today)}</span>
                    </button>
                  </li>
                ))}
                {homework.map((h) => (
                  <li key={h.id}>
                    <button type="button" onClick={() => openDialog({ kind: 'homework', homework: h })} className="flex w-full items-center gap-2 text-left hover:text-accent">
                      <NotebookPen className="size-4 text-ink-3" aria-hidden />
                      <span className="flex-1 truncate">{h.title}</span>
                      <span className="text-ink-3">{relativeDay(h.dueDate, d.today)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13.5px] text-ink-3">Keine anstehenden Prüfungen oder Hausaufgaben.</p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
