import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ClipboardList, FileText, Plus, Ticket } from 'lucide-react';
import { EXAM_TYPE_LABEL } from '../domain/constants';
import { berlinToEpoch, diffDays, formatCountdown, formatDate, formatDuration } from '../domain/dates';
import { jokerForExam } from '../domain/jokers';
import { examEffectiveDate, examPhase, examProgress, gradeForExam } from '../domain/planner';
import type { Exam, ExamType } from '../domain/types';
import { useStore } from '../data/store';
import { useDerived, useDocumentTitle, useNow } from '../lib/hooks';
import { cn } from '../lib/cn';
import { openDialog } from '../components/forms/dialogs';
import { PageHeader } from '../components/layout/AppShell';
import { Badge, Button, Card, EmptyState, ProgressBar, Segmented, Select } from '../components/ui/primitives';
import { GradeBadge, SubjectIcon } from '../components/ui/bits';

const PHASE_LABEL = { geplant: 'Geplant', heute: 'Heute', nachschreiben: 'Nachschreiben', vorbei: 'Note fehlt', benotet: 'Benotet' } as const;

function Countdown() {
  const d = useDerived();
  const now = useNow(1000);
  const next = d.upcoming[0];
  if (!next) return null;
  const s = d.subjectMap.get(next.exam.subjectId);
  const at = berlinToEpoch(next.date, (next.date === next.exam.date ? next.exam.time : next.exam.makeupTime) ?? '08:00');
  const p = examProgress(next.exam);
  return (
    <section className="mb-6 overflow-hidden rounded-[24px] border border-line bg-surface" aria-labelledby="next-exam">
      <div className="flex flex-wrap items-center gap-5 p-5 sm:p-6">
        <SubjectIcon subject={s} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-ink-3">Nächste Prüfung</p>
          <h2 id="next-exam" className="font-display text-[24px] font-semibold leading-tight">
            {next.exam.title}
          </h2>
          <p className="text-[14px] text-ink-2">
            {EXAM_TYPE_LABEL[next.exam.type]} in {s?.name}, {formatDate(next.date, 'long')}
            {next.date !== next.exam.date && ' (Nachschreibtermin)'}
          </p>
        </div>
        <div className="text-right">
          <div className="text-[34px] font-semibold leading-none tnum">{at - now > 86_400_000 ? formatDuration(at - now) : formatCountdown(at - now)}</div>
          <div className="mt-1 text-[12.5px] text-ink-3">{at > now ? 'bis zum Beginn' : 'läuft gerade'}</div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-line bg-raised px-5 py-3 sm:px-6">
        <span className="text-[13px] text-ink-3">Lernfortschritt</span>
        <ProgressBar value={p} className="max-w-xs flex-1" label="Lernfortschritt" />
        <span className="text-[13px] font-semibold tnum">{Math.round(p * 100)} %</span>
        <Button size="sm" variant="soft" className="ml-auto" onClick={() => openDialog({ kind: 'examDetail', examId: next.exam.id })}>
          Checkliste öffnen
        </Button>
      </div>
    </section>
  );
}

function ExamRow({ exam }: { exam: Exam }) {
  const data = useStore((s) => s.data);
  const d = useDerived();
  const s = d.subjectMap.get(exam.subjectId);
  const phase = examPhase(exam, d.today, data.grades, data.jokers);
  const grade = gradeForExam(exam.id, data.grades);
  const joker = jokerForExam(exam.id, data.jokers);
  const eff = examEffectiveDate(exam, data.jokers);
  const days = eff ? diffDays(eff, d.today) : null;
  const p = examProgress(exam);
  return (
    <li>
      <button type="button" onClick={() => openDialog({ kind: 'examDetail', examId: exam.id })} className="flex w-full items-center gap-3 rounded-2xl px-2 py-3 text-left transition-colors hover:bg-raised sm:gap-4">
        <SubjectIcon subject={s} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="truncate text-[14.5px] font-semibold">{exam.title}</span>
            <Badge tone={exam.type === 'klassenarbeit' ? 'accent' : 'neutral'}>{EXAM_TYPE_LABEL[exam.type]}</Badge>
            {joker && (
              <Badge tone="warn">
                <Ticket className="mr-0.5 inline size-3" aria-hidden />
                Joker
              </Badge>
            )}
          </span>
          <span className="block text-[12.5px] text-ink-3">
            {s?.name}, {formatDate(exam.date, 'medium')}
            {exam.time ? `, ${exam.time} Uhr` : ''}
            {exam.makeupDate ? `, Nachschreiben ${formatDate(exam.makeupDate)}` : ''}
            {exam.topic ? ` – ${exam.topic}` : ''}
          </span>
          {phase !== 'benotet' && phase !== 'vorbei' && (
            <span className="mt-1.5 flex items-center gap-2">
              <ProgressBar value={p} thin className="max-w-40" label="Lernfortschritt" />
              <span className="text-[12px] text-ink-3 tnum">{Math.round(p * 100)} %</span>
            </span>
          )}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          {grade ? <GradeBadge value={grade.value} raw={grade.raw} /> : days != null && days >= 0 ? <span className="text-[18px] font-semibold tnum">{days === 0 ? 'Heute' : days === 1 ? 'Morgen' : `${days} T`}</span> : null}
          <span className={cn('text-[12px]', phase === 'vorbei' ? 'font-semibold text-warn' : 'text-ink-3')}>{PHASE_LABEL[phase]}</span>
        </span>
      </button>
    </li>
  );
}

export default function Exams() {
  useDocumentTitle('Klassenarbeiten & Tests');
  const data = useStore((s) => s.data);
  const d = useDerived();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<'upcoming' | 'past' | 'all'>('upcoming');
  const [type, setType] = useState<ExamType | ''>('');
  const [subject, setSubject] = useState('');

  useEffect(() => {
    const id = params.get('id');
    if (!id) return;
    if (data.exams.some((e) => e.id === id)) openDialog({ kind: 'examDetail', examId: id });
    params.delete('id');
    setParams(params, { replace: true });
  }, [params, setParams, data.exams]);

  const list = useMemo(() => {
    return data.exams
      .filter((e) => (!type || e.type === type) && (!subject || e.subjectId === subject))
      .filter((e) => {
        const phase = examPhase(e, d.today, data.grades, data.jokers);
        if (tab === 'upcoming') return phase === 'geplant' || phase === 'heute' || phase === 'nachschreiben' || phase === 'vorbei';
        if (tab === 'past') return phase === 'benotet' || (e.date < d.today && phase !== 'nachschreiben');
        return true;
      })
      .sort((a, b) => (tab === 'past' ? b.date.localeCompare(a.date) : (examEffectiveDate(a, data.jokers) ?? a.date).localeCompare(examEffectiveDate(b, data.jokers) ?? b.date)));
  }, [data.exams, data.grades, data.jokers, d.today, tab, type, subject]);

  const missingGrades = data.exams.filter((e) => examPhase(e, d.today, data.grades, data.jokers) === 'vorbei').length;

  return (
    <div>
      <PageHeader
        title="Klassenarbeiten & Tests"
        description="Plane Prüfungen mit Lernstoff und Checkliste. Nach der Prüfung übernimmst du die Note direkt – ohne doppelte Einträge."
        actions={
          <>
            <Button icon={ClipboardList} onClick={() => openDialog({ kind: 'exam', defaults: { type: 'test' } })}>
              Test
            </Button>
            <Button variant="primary" icon={FileText} onClick={() => openDialog({ kind: 'exam', defaults: { type: 'klassenarbeit' } })}>
              Klassenarbeit
            </Button>
          </>
        }
      />
      <Countdown />
      {missingGrades > 0 && (
        <p className="mb-4 rounded-2xl bg-[color-mix(in_oklab,var(--c-warn)_14%,transparent)] px-4 py-3 text-[14px]">
          Für {missingGrades} vergangene {missingGrades === 1 ? 'Prüfung fehlt' : 'Prüfungen fehlen'} noch die Note. Öffne die Prüfung und übernimm die Note.
        </p>
      )}
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <Segmented label="Zeitraum" value={tab} onChange={setTab} options={[{ value: 'upcoming', label: 'Anstehend' }, { value: 'past', label: 'Vergangen' }, { value: 'all', label: 'Alle' }]} />
        <Select aria-label="Prüfungsart" value={type} onChange={(e) => setType(e.target.value as ExamType | '')} className="h-9 w-auto">
          <option value="">Alle Arten</option>
          <option value="klassenarbeit">Klassenarbeiten</option>
          <option value="test">Tests</option>
        </Select>
        <Select aria-label="Fach" value={subject} onChange={(e) => setSubject(e.target.value)} className="h-9 w-auto">
          <option value="">Alle Fächer</option>
          {data.subjects
            .filter((s) => s.graded && !s.archived)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </Select>
      </div>
      <Card bodyClassName="px-2 sm:px-3">
        {list.length ? (
          <ul className="divide-y divide-line">
            {list.map((e) => (
              <ExamRow key={e.id} exam={e} />
            ))}
          </ul>
        ) : (
          <EmptyState icon={ClipboardList} title={tab === 'upcoming' ? 'Keine anstehenden Prüfungen' : 'Keine Prüfungen gefunden'} action={<Button variant="primary" icon={Plus} onClick={() => openDialog({ kind: 'exam' })}>Prüfung eintragen</Button>}>
            Trage Klassenarbeiten und Tests ein, um Countdown, Lern-Checkliste und Erinnerungen zu nutzen.
          </EmptyState>
        )}
      </Card>
    </div>
  );
}
