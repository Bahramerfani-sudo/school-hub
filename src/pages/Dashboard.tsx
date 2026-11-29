import { useMemo, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarClock,
  Check,
  ClipboardList,
  Coffee,
  GraduationCap,
  NotebookPen,
  Plus,
  RectangleVertical,
  Sparkles,
  Target,
  Ticket,
  TreePalm,
} from 'lucide-react';
import { MEASURES } from '../domain/constants';
import { addDays, berlinToEpoch, diffDays, formatClock, formatCountdown, formatDate, formatDuration, relativeDay, weekdayName, zonedParts } from '../domain/dates';
import { dayInfo, nextSchoolDay } from '../domain/calendar';
import { formatAverage, runningAverage, sortGradesByDate, termLabel, bestAndWeakestSubject } from '../domain/grades';
import { goalProgress } from '../domain/goals';
import { generateInsights } from '../domain/insights';
import { examProgress, homeworkStatus, homeworkThisWeek, compareHomework } from '../domain/planner';
import { daySlots, liveStatus } from '../domain/timetable';
import { useStore } from '../data/store';
import { setHomeworkStatus } from '../data/actions';
import { useDerived, useDocumentTitle, useNow } from '../lib/hooks';
import { cn } from '../lib/cn';
import { openDialog } from '../components/forms/dialogs';
import { Badge, Button, Card, EmptyState, ProgressBar } from '../components/ui/primitives';
import { AverageValue, GradeBadge, SubjectDot, SubjectIcon } from '../components/ui/bits';
import { Icon } from '../components/ui/icons';
import { Sparkline } from '../components/charts/Sparkline';
import { DayRibbon, EntryFlags, Meta, entryLabel, slotColor } from '../components/timetable/TimetableBits';
import { CardMeter } from '../components/cards/CardMeter';

function greeting(hour: number): string {
  if (hour < 5) return 'Gute Nacht';
  if (hour < 11) return 'Guten Morgen';
  if (hour < 18) return 'Guten Tag';
  if (hour < 23) return 'Guten Abend';
  return 'Gute Nacht';
}

function Header() {
  const now = useNow(1000);
  const p = zonedParts(now);
  const d = useDerived();
  const name = useStore((s) => s.data.settings.profile.name);
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 md:mb-8">
      <div className="min-w-0">
        <h1 className="font-display text-[28px] font-semibold leading-[1.1] md:text-[36px]">
          {greeting(p.hour)}
          {name ? `, ${name.split(' ')[0]}` : ''}
        </h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14.5px] text-ink-3">
          <span>{formatDate(d.today, 'long')}</span>
          <span className="font-semibold text-ink-2 tnum" aria-label="Uhrzeit">
            {formatClock(now)} Uhr
          </span>
          {d.currentTerm && <span>{termLabel(d.currentTerm)}</span>}
        </p>
      </div>
      <div className="no-print -mx-4 flex w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 no-scrollbar sm:mx-0 sm:w-auto sm:px-0">
        <Button size="sm" icon={GraduationCap} onClick={() => openDialog({ kind: 'grade' })}>
          Note
        </Button>
        <Button size="sm" icon={RectangleVertical} onClick={() => openDialog({ kind: 'card' })}>
          Gelbe Karte
        </Button>
        <Button size="sm" icon={NotebookPen} onClick={() => openDialog({ kind: 'homework' })}>
          Hausaufgabe
        </Button>
        <Button size="sm" icon={ClipboardList} onClick={() => openDialog({ kind: 'exam', defaults: { type: 'test' } })}>
          Test
        </Button>
      </div>
    </div>
  );
}

function NowHero() {
  const now = useNow(1000);
  const d = useDerived();
  const live = liveStatus(now, d.timetable);
  const dayLabel = live.day.kind === 'school' ? null : live.day.label;
  const showDate = live.next && live.next.date !== live.today ? live.next.date : live.today;
  const ribbonSlots = showDate === live.today && live.day.kind === 'school' ? live.slots : daySlots(showDate, d.timetable);
  const cur = live.current;
  const next = live.next;

  let eyebrow = '';
  let headline = '';
  let sub: ReactNode = null;
  let countdownTarget: number | null = null;
  let countdownLabel = '';
  let progress: number | null = null;
  let entryTeacher: string | undefined;
  let entryRoom: string | undefined;
  let roomChanged = false;
  let color = 'var(--c-accent)';

  if (cur) {
    eyebrow = `Jetzt im ${cur.slot.period.label}`;
    headline = entryLabel(cur.slot);
    entryTeacher = cur.slot.attended?.teacher;
    entryRoom = cur.slot.attended?.room;
    roomChanged = !!cur.slot.attended?.roomChanged;
    color = slotColor(cur.slot, d.subjectMap);
    countdownTarget = cur.end;
    countdownLabel = 'bis Stundenende';
    progress = (now - cur.start) / (cur.end - cur.start);
    sub = next ? (
      <>
        Danach: <strong className="text-ink">{entryLabel(next.slot)}</strong> {next.date === live.today ? `um ${next.slot.period.start}` : `${relativeDay(next.date, live.today)}, ${next.slot.period.start}`}
      </>
    ) : (
      'Letzte Stunde für heute.'
    );
  } else if (live.breakUntil && next) {
    eyebrow = 'Pause';
    headline = `Gleich: ${entryLabel(next.slot)}`;
    entryTeacher = next.slot.attended?.teacher;
    entryRoom = next.slot.attended?.room;
    roomChanged = !!next.slot.attended?.roomChanged;
    color = slotColor(next.slot, d.subjectMap);
    countdownTarget = live.breakUntil;
    countdownLabel = `bis ${next.slot.period.label} (${next.slot.period.start} Uhr)`;
  } else if (next) {
    const sameDay = next.date === live.today;
    eyebrow = sameDay ? 'Heute' : live.day.kind === 'weekend' ? 'Wochenende' : dayLabel ? `${dayLabel}` : live.finishedToday ? 'Unterricht für heute beendet' : 'Kein Unterricht heute';
    headline = `${sameDay ? 'Erste Stunde' : 'Nächste Stunde'}: ${entryLabel(next.slot)}`;
    entryTeacher = next.slot.attended?.teacher;
    entryRoom = next.slot.attended?.room;
    roomChanged = !!next.slot.attended?.roomChanged;
    color = slotColor(next.slot, d.subjectMap);
    countdownTarget = next.start;
    countdownLabel = sameDay ? `bis ${next.slot.period.start} Uhr` : `bis ${weekdayName(zonedParts(next.start).weekday)}, ${formatDate(next.date, 'dayMonth')}, ${next.slot.period.start} Uhr`;
  } else {
    eyebrow = dayLabel ?? 'Kein Unterricht';
    headline = 'Kein anstehender Unterricht gefunden';
    sub = 'Ergänze Unterrichtszeiten oder Ferientermine in den Einstellungen.';
  }

  const remaining = countdownTarget != null ? countdownTarget - now : null;

  return (
    <section className="relative overflow-hidden rounded-[24px] border border-line bg-surface p-5 sm:p-6 lg:col-span-7" aria-labelledby="now-title">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-1" style={{ background: color }} aria-hidden />
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-[12rem] flex-1">
          <p className="text-[13px] font-semibold text-ink-3">{eyebrow}</p>
          <h2 id="now-title" className="mt-1 font-display text-[24px] font-semibold leading-tight sm:text-[28px]">
            {headline}
          </h2>
          {(entryTeacher || entryRoom) && <Meta teacher={entryTeacher} room={entryRoom} roomChanged={roomChanged} className="mt-2 text-[13.5px]" />}
        </div>
        {remaining != null && (
          <div className="sm:text-right">
            <div className="text-[30px] font-semibold leading-none tnum sm:text-[36px]" aria-live="off">
              {remaining > 86_400_000 ? formatDuration(remaining) : formatCountdown(remaining)}
            </div>
            <div className="mt-1 text-[12.5px] text-ink-3">{countdownLabel}</div>
          </div>
        )}
      </div>
      {progress != null && <ProgressBar value={progress} color={color} className="mt-4" label="Fortschritt der aktuellen Stunde" />}
      <div className="mt-5">
        <DayRibbon slots={ribbonSlots} subjects={d.subjectMap} now={now} isToday={showDate === live.today} />
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-3">
          {sub && <span>{sub}</span>}
          {live.day.kind === 'school' && live.dayEnd && <span>Unterrichtsende heute: {live.dayEnd.known ? `${live.dayEnd.time} Uhr` : 'nicht bekannt'}</span>}
          {showDate !== live.today && <span>Plan für {formatDate(showDate, 'weekdayLong')}, {formatDate(showDate, 'dayMonth')}</span>}
          {live.untimed.length > 0 && <span>{live.untimed.map((s) => `${s.period.label}: ${entryLabel(s)}`).join(', ')} (Uhrzeit unbekannt)</span>}
        </div>
      </div>
    </section>
  );
}

function AverageCard() {
  const d = useDerived();
  const data = useStore((s) => s.data);
  const trend = useMemo(() => runningAverage(d.termGrades, data.subjects, data.settings.grading), [d.termGrades, data.subjects, data.settings.grading]);
  const values = trend.map((t) => t.average);
  const delta = values.length >= 2 ? values[values.length - 1] - values[values.length - 2] : null;
  const { best, weakest } = bestAndWeakestSubject(d.termStats);
  const target = data.settings.grading.overallTarget;
  return (
    <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6 lg:col-span-5" aria-labelledby="avg-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="avg-title" className="text-[13px] font-semibold text-ink-3">
            Gesamtdurchschnitt{d.currentTerm ? ` im ${d.currentTerm.half}. Halbjahr` : ''}
          </h2>
          <div className="mt-1 flex items-baseline gap-3">
            <span className="text-[48px] font-semibold leading-none">{formatAverage(d.termAverage)}</span>
            {delta != null && Math.abs(delta) >= 0.005 && (
              <Badge tone={delta < 0 ? 'good' : 'warn'} title="Veränderung durch die letzte Note">
                {delta < 0 ? 'besser' : 'schlechter'} um {formatAverage(Math.abs(delta))}
              </Badge>
            )}
          </div>
        </div>
        <Sparkline values={values.slice(-14)} label="Entwicklung des Durchschnitts" />
      </div>
      {d.termAverage == null ? (
        <p className="mt-4 text-[13.5px] text-ink-3">Noch keine Noten in diesem Halbjahr. Fächer ohne Noten zählen nicht als 0.</p>
      ) : (
        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 text-[13.5px]">
          <div>
            <dt className="text-ink-3">Bestes Fach</dt>
            <dd className="mt-0.5 flex items-center gap-2 font-semibold">
              {best ? (
                <>
                  <SubjectDot color={best.subject.color} />
                  <span className="truncate">{best.subject.name}</span>
                  <AverageValue value={best.average} dot={false} className="ml-auto text-ink-2" />
                </>
              ) : (
                '–'
              )}
            </dd>
          </div>
          <div>
            <dt className="text-ink-3">Schwächstes Fach</dt>
            <dd className="mt-0.5 flex items-center gap-2 font-semibold">
              {weakest ? (
                <>
                  <SubjectDot color={weakest.subject.color} />
                  <span className="truncate">{weakest.subject.name}</span>
                  <AverageValue value={weakest.average} dot={false} className="ml-auto text-ink-2" />
                </>
              ) : (
                '–'
              )}
            </dd>
          </div>
          <div>
            <dt className="text-ink-3">Schuljahr</dt>
            <dd className="mt-0.5 font-semibold">{formatAverage(d.yearAverage)}</dd>
          </div>
          <div>
            <dt className="text-ink-3">{target != null ? 'Dein Ziel' : 'Noten im Halbjahr'}</dt>
            <dd className="mt-0.5 font-semibold">{target != null ? formatAverage(target) : d.termGrades.length}</dd>
          </div>
        </dl>
      )}
      <Link to="/noten" className="mt-4 inline-flex items-center gap-1 text-[13.5px] font-semibold text-accent hover:underline">
        Zu den Noten <ArrowUpRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}

function TodayCard() {
  const d = useDerived();
  const data = useStore((s) => s.data);
  const info = dayInfo(d.today, data.holidays, data.events);
  const date = info.kind === 'school' ? d.today : nextSchoolDay(addDays(d.today, 1), data.holidays, data.events) ?? d.today;
  const slots = daySlots(date, d.timetable).filter((s) => s.entries.length);
  const examsThatDay = data.exams.filter((e) => e.date === date || e.makeupDate === date);
  const hwDue = data.homework.filter((h) => h.dueDate === date && h.status !== 'erledigt');
  return (
    <Card
      className="lg:col-span-4"
      title={date === d.today ? 'Stundenplan heute' : `Nächster Schultag: ${formatDate(date, 'weekdayLong')}`}
      description={date === d.today ? undefined : formatDate(date, 'dayMonthLong')}
      action={
        <Link to="/stundenplan" className="rounded-lg px-2 py-1 text-[13px] font-semibold text-accent hover:bg-accent-soft">
          Plan
        </Link>
      }
    >
      <ol className="-mx-1 space-y-0.5">
        {slots.map((s) => {
          const e = s.attended;
          const exam = examsThatDay.find((x) => x.subjectId === e?.subjectId);
          const hw = hwDue.filter((h) => h.subjectId === e?.subjectId).length;
          return (
            <li key={s.period.id} className={cn('flex items-center gap-3 rounded-xl px-1 py-1.5', e?.cancelled && 'opacity-55')}>
              <span className="w-12 shrink-0 text-[12px] leading-tight text-ink-3 tnum">
                {s.period.start ?? s.period.label.replace('. Block', '.')}
                <span className="block">{s.period.end ?? 'Block'}</span>
              </span>
              <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: slotColor(s, d.subjectMap) }} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className={cn('block truncate text-[14px] font-semibold', e?.cancelled && 'line-through')}>{entryLabel(s) || (s.optionalOnly ? 'Förderunterricht (optional)' : '–')}</span>
                {e ? <Meta teacher={e.teacher} room={e.room} roomChanged={e.roomChanged} /> : s.unresolvedGroup && <span className="text-[12.5px] text-ink-3">{s.entries.length} Gruppen – in den Einstellungen wählen</span>}
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                {e && <EntryFlags entry={e} />}
                {exam && <Badge tone="accent">{exam.type === 'test' ? 'Test' : 'KA'}</Badge>}
                {hw > 0 && <Badge tone="neutral">{hw} HA</Badge>}
              </span>
            </li>
          );
        })}
      </ol>
      {!slots.length && <EmptyState compact icon={Coffee} title="Kein Unterricht eingetragen" />}
    </Card>
  );
}

function HomeworkCard() {
  const d = useDerived();
  const homework = useStore((s) => s.data.homework);
  const open = homework.filter((h) => h.status !== 'erledigt').sort((a, b) => compareHomework(a, b, d.today));
  return (
    <Card
      className="lg:col-span-4"
      title="Offene Hausaufgaben"
      description={open.length ? `${open.length} offen` : undefined}
      action={
        <>
          <Button size="sm" variant="ghost" icon={Plus} onClick={() => openDialog({ kind: 'homework' })}>
            Neu<span className="sr-only"> Hausaufgabe eintragen</span>
          </Button>
        </>
      }
    >
      {open.length ? (
        <ul className="-mx-1 space-y-0.5">
          {open.slice(0, 5).map((h) => {
            const st = homeworkStatus(h, d.today);
            const s = d.subjectMap.get(h.subjectId);
            return (
              <li key={h.id} className="flex items-center gap-3 rounded-xl px-1 py-1.5">
                <button
                  type="button"
                  onClick={() => setHomeworkStatus(h.id, 'erledigt')}
                  className="flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-line-strong text-transparent transition-colors hover:border-accent hover:text-accent"
                  aria-label={`„${h.title}“ als erledigt markieren`}
                >
                  <Check className="size-3.5" strokeWidth={3} aria-hidden />
                </button>
                <button type="button" onClick={() => openDialog({ kind: 'homework', homework: h })} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-[14px] font-semibold">{h.title}</span>
                  <span className="flex items-center gap-1.5 text-[12.5px] text-ink-3">
                    <SubjectDot color={s?.color ?? 'var(--c-ink-3)'} className="size-2" />
                    {s?.name}
                  </span>
                </button>
                <Badge tone={st === 'ueberfaellig' ? 'bad' : diffDays(h.dueDate, d.today) <= 1 ? 'warn' : 'neutral'}>{st === 'ueberfaellig' ? 'Überfällig' : relativeDay(h.dueDate, d.today)}</Badge>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState compact icon={NotebookPen} title="Alles erledigt">
          Neue Aufgaben trägst du mit „Neu“ ein.
        </EmptyState>
      )}
      {open.length > 5 && (
        <Link to="/hausaufgaben" className="mt-2 inline-block text-[13px] font-semibold text-accent hover:underline">
          Alle {open.length} anzeigen
        </Link>
      )}
    </Card>
  );
}

function ExamsCard() {
  const d = useDerived();
  const now = useNow(60_000);
  const items = [d.nextKA && { ...d.nextKA, label: 'Nächste Klassenarbeit' }, d.nextTest && { ...d.nextTest, label: 'Nächster Test' }].filter(Boolean) as { exam: import('../domain/types').Exam; date: string; label: string }[];
  return (
    <Card
      className="lg:col-span-4"
      title="Klassenarbeiten & Tests"
      action={
        <Link to="/pruefungen" className="rounded-lg px-2 py-1 text-[13px] font-semibold text-accent hover:bg-accent-soft">
          Alle
        </Link>
      }
    >
      {items.length ? (
        <ul className="space-y-3">
          {items.map(({ exam, date, label }) => {
            const s = d.subjectMap.get(exam.subjectId);
            const days = diffDays(date, d.today);
            const p = examProgress(exam);
            const at = berlinToEpoch(date, exam.time ?? '08:00');
            return (
              <li key={exam.id}>
                <button type="button" onClick={() => openDialog({ kind: 'examDetail', examId: exam.id })} className="flex w-full items-center gap-3 rounded-2xl border border-line p-3 text-left transition-colors hover:border-line-strong">
                  <SubjectIcon subject={s} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12px] text-ink-3">{label}</span>
                    <span className="block truncate text-[14px] font-semibold">{exam.title}</span>
                    <span className="mt-1.5 flex items-center gap-2">
                      <ProgressBar value={p} thin className="max-w-28" label="Lernfortschritt" />
                      <span className="text-[12px] text-ink-3 tnum">{Math.round(p * 100)} %</span>
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[20px] font-semibold leading-none tnum">{days === 0 ? 'Heute' : days === 1 ? 'Morgen' : days}</span>
                    <span className="mt-1 block text-[12px] text-ink-3">{days > 1 ? 'Tage' : days === 0 && at > now ? `in ${formatDuration(at - now)}` : formatDate(date, 'dayMonth')}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState compact icon={ClipboardList} title="Keine anstehenden Prüfungen" action={<Button size="sm" variant="soft" icon={Plus} onClick={() => openDialog({ kind: 'exam' })}>Eintragen</Button>} />
      )}
    </Card>
  );
}

function WeekCard() {
  const d = useDerived();
  const data = useStore((s) => s.data);
  const navigate = useNavigate();
  const wd = zonedParts().weekday;
  const monday = addDays(d.today, wd >= 6 ? 8 - wd : 1 - wd);
  const days = Array.from({ length: 5 }, (_, i) => addDays(monday, i));
  return (
    <Card className="lg:col-span-8" title={wd >= 6 ? 'Kommende Woche' : 'Diese Woche'} description={`${formatDate(days[0], 'dayMonth')} – ${formatDate(days[4], 'dayMonth')}`}>
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {days.map((date) => {
          const info = dayInfo(date, data.holidays, data.events);
          const slots = info.kind === 'school' ? daySlots(date, d.timetable).filter((s) => s.counts) : [];
          const exams = data.exams.filter((e) => e.date === date || e.makeupDate === date);
          const hw = data.homework.filter((h) => h.dueDate === date && h.status !== 'erledigt');
          const events = data.events.filter((e) => e.date === date && e.category !== 'unterrichtsfrei');
          const isToday = date === d.today;
          return (
            <button
              key={date}
              type="button"
              onClick={() => navigate(`/kalender?date=${date}&view=day`)}
              className={cn('flex min-h-[132px] flex-col rounded-2xl border p-2 text-left transition-colors sm:p-3', isToday ? 'border-transparent bg-accent-soft' : 'border-line hover:border-line-strong', date < d.today && 'opacity-60')}
            >
              <span className={cn('text-[12px] font-semibold', isToday ? 'text-accent' : 'text-ink-3')}>{weekdayName(1 + days.indexOf(date), true)}</span>
              <span className="text-[14px] font-semibold leading-tight tnum sm:text-[17px]">{formatDate(date, 'dayMonth').replace('.', '')}</span>
              {info.kind !== 'school' ? (
                <span className="mt-2 line-clamp-3 text-[11.5px] leading-snug text-ink-3">{info.label}</span>
              ) : (
                <>
                  <span className="mt-2 flex flex-wrap gap-0.5" aria-label={`${slots.length} Blöcke`}>
                    {slots.map((s) => (
                      <span key={s.period.id} className="h-1.5 w-2.5 rounded-full sm:w-3.5" style={{ background: slotColor(s, d.subjectMap) }} />
                    ))}
                  </span>
                  <span className="mt-auto space-y-0.5 pt-2 text-[11.5px] leading-tight">
                    {exams.map((e) => (
                      <span key={e.id} className="flex items-center gap-1 truncate font-semibold">
                        <ClipboardList className="size-3 shrink-0 text-accent" aria-hidden />
                        <span className="truncate">{d.subjectMap.get(e.subjectId)?.short}</span>
                      </span>
                    ))}
                    {hw.length > 0 && (
                      <span className="flex items-center gap-1 text-ink-2">
                        <NotebookPen className="size-3 shrink-0" aria-hidden />
                        {hw.length}
                      </span>
                    )}
                    {events.length > 0 && (
                      <span className="flex items-center gap-1 truncate text-ink-2">
                        <CalendarClock className="size-3 shrink-0" aria-hidden />
                        <span className="truncate">{events[0].title}</span>
                      </span>
                    )}
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>
    </Card>
  );
}

function HolidayCard() {
  const d = useDerived();
  const data = useStore((s) => s.data);
  const current = dayInfo(d.today, data.holidays, []);
  const h = d.holiday;
  return (
    <section className="relative overflow-hidden rounded-[20px] border border-line bg-surface p-5 lg:col-span-4" aria-labelledby="holiday-title">
      <div className="flex items-center gap-2 text-[13px] font-semibold text-ink-3">
        <TreePalm className="size-4" aria-hidden />
        <h2 id="holiday-title">Ferien</h2>
      </div>
      {current.kind === 'holiday' && current.holiday ? (
        <div className="mt-3">
          <p className="font-display text-[22px] font-semibold leading-tight">{current.holiday.name}</p>
          <p className="mt-1 text-[13.5px] text-ink-3">Bis {formatDate(current.holiday.end, 'medium')} – noch {diffDays(current.holiday.end, d.today) + 1} freie Tage.</p>
        </div>
      ) : h ? (
        <div className="mt-3">
          <p className="text-[13.5px] text-ink-3">{h.holiday.name}</p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="text-[44px] font-semibold leading-none">{h.schoolDays}</span>
            <span className="text-[14px] text-ink-2">{h.schoolDays === 1 ? 'Schultag' : 'Schultage'}</span>
          </p>
          <p className="mt-2 text-[13px] text-ink-3">
            Ab {formatDate(h.holiday.start, 'medium')} · in {h.daysUntil} {h.daysUntil === 1 ? 'Tag' : 'Tagen'}
          </p>
        </div>
      ) : (
        <p className="mt-3 text-[13.5px] text-ink-3">Keine weiteren Ferientermine hinterlegt. Ergänze sie unter Einstellungen → Ferien.</p>
      )}
    </section>
  );
}

function CardsCard() {
  const d = useDerived();
  const st = d.cardStatus;
  return (
    <Card
      className="lg:col-span-4"
      title="Gelbe Karten"
      action={
        <Link to="/karten" className="rounded-lg px-2 py-1 text-[13px] font-semibold text-accent hover:bg-accent-soft">
          Details
        </Link>
      }
    >
      <div className="flex items-baseline gap-2">
        <span className="text-[40px] font-semibold leading-none">{st.active}</span>
        <span className="text-[14px] text-ink-2">{st.active === 1 ? 'aktive Karte' : 'aktive Karten'}</span>
      </div>
      <CardMeter active={st.active} size="sm" showLabels={false} className="mt-3" />
      <p className="mt-3 text-[13.5px] text-ink-2">
        {st.nextLevel != null ? (
          <>
            Noch <strong className="text-ink">{st.toNext}</strong> bis Stufe {st.nextLevel} ({MEASURES[st.nextLevel].title}).
          </>
        ) : (
          'Höchste Maßnahmenstufe erreicht.'
        )}
      </p>
      {d.pendingHolidays.length > 0 && (
        <button type="button" onClick={() => openDialog({ kind: 'removal', holidayId: d.pendingHolidays[0].holiday.id })} className="mt-3 w-full rounded-xl bg-[color-mix(in_oklab,var(--c-warn)_14%,transparent)] px-3 py-2 text-left text-[13px] font-semibold">
          Nach den {d.pendingHolidays[0].holiday.name}: Wurden Karten entfernt?
        </button>
      )}
    </Card>
  );
}

function JokersCard() {
  const d = useDerived();
  return (
    <Card
      className="lg:col-span-4"
      title="Joker"
      description={d.currentTerm ? termLabel(d.currentTerm) : undefined}
      action={
        <Link to="/joker" className="rounded-lg px-2 py-1 text-[13px] font-semibold text-accent hover:bg-accent-soft">
          Joker
        </Link>
      }
    >
      <div className="grid grid-cols-2 gap-2">
        {(['klassenarbeit', 'test'] as const).map((t) => {
          const s = d.jokers[t];
          return (
            <div key={t} className={cn('relative overflow-hidden rounded-2xl p-3', s.available ? 'joker-foil text-white' : 'bg-sunken text-ink-3')} style={{ ['--joker-a' as string]: t === 'test' ? '#0e7c86' : '#2f55e4', ['--joker-b' as string]: t === 'test' ? '#14324a' : '#1b1f5e' }}>
              <Ticket className="size-5" aria-hidden />
              <div className="mt-3 text-[13px] font-semibold">{t === 'test' ? 'Test' : 'Klassenarbeit'}</div>
              <div className={cn('text-[12px]', s.available ? 'text-white/80' : '')}>{s.available ? 'Verfügbar' : s.usage ? `Benutzt · ${d.subjectName(s.usage.subjectId)}` : 'Kein Halbjahr'}</div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function GoalsCard() {
  const d = useDerived();
  const goals = useStore((s) => s.data.goals).filter((g) => !g.archived);
  return (
    <Card
      className="lg:col-span-4"
      title="Ziele"
      action={
        <Link to="/ziele" className="rounded-lg px-2 py-1 text-[13px] font-semibold text-accent hover:bg-accent-soft">
          Alle
        </Link>
      }
    >
      {goals.length ? (
        <ul className="space-y-3">
          {goals.slice(0, 3).map((g) => {
            const p = goalProgress(g, d.goalContext);
            return (
              <li key={g.id}>
                <div className="flex items-center justify-between gap-2 text-[13.5px]">
                  <span className="truncate font-semibold">{g.title}</span>
                  <span className="shrink-0 text-ink-3 tnum">{p.achieved ? 'Erreicht' : `${p.current} / ${p.target}`}</span>
                </div>
                <ProgressBar value={p.ratio} color={p.achieved ? 'var(--c-good)' : undefined} className="mt-1.5" label={g.title} />
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState compact icon={Target} title="Noch keine Ziele" action={<Button size="sm" variant="soft" icon={Plus} onClick={() => openDialog({ kind: 'goal' })}>Ziel setzen</Button>} />
      )}
    </Card>
  );
}

const TONE_STYLE = { positive: 'text-good', info: 'text-accent', attention: 'text-warn' } as const;

function InsightsCard() {
  const d = useDerived();
  const data = useStore((s) => s.data);
  const insights = useMemo(
    () =>
      generateInsights({
        today: d.today,
        stats: d.termStats,
        overall: d.termAverage,
        overallTarget: data.settings.grading.overallTarget,
        homework: data.homework,
        weekHomework: homeworkThisWeek(data.homework, d.today),
        cards: d.cardStatus,
        daysSinceLastCard: d.daysSinceLastCard,
        pendingHolidays: d.pendingHolidays,
        pendingMeasures: d.measuresPending,
        openMeasures: d.measuresOpen,
        jokers: d.currentTerm ? d.jokers : null,
        nextKA: d.nextKA,
        nextTest: d.nextTest,
        holiday: d.holiday,
        subjectName: d.subjectName,
      }),
    [d, data.homework, data.settings.grading.overallTarget],
  );
  return (
    <Card className="lg:col-span-7" title="Hinweise für dich" description="Regelbasiert aus deinen gespeicherten Daten berechnet.">
      {insights.length ? (
        <ul className="-mx-1 space-y-1">
          {insights.slice(0, 6).map((i) => (
            <li key={i.id}>
              <Link to={i.to ?? '/'} className="flex items-start gap-3 rounded-xl px-1 py-2 hover:bg-raised">
                <span className={cn('mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-sunken', TONE_STYLE[i.tone])}>
                  <Icon name={i.icon} className="size-4" strokeWidth={2} />
                </span>
                <span className="text-[14px] leading-relaxed text-ink-2">{i.text}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState compact icon={Sparkles} title="Noch keine Hinweise">
          Sobald du Noten, Hausaufgaben oder Prüfungen einträgst, erscheinen hier passende Hinweise.
        </EmptyState>
      )}
    </Card>
  );
}

function RecentGradesCard() {
  const d = useDerived();
  const grades = useStore((s) => s.data.grades);
  const recent = sortGradesByDate(grades).slice(-5).reverse();
  return (
    <Card
      className="lg:col-span-5"
      title="Zuletzt eingetragen"
      action={
        <Button size="sm" variant="ghost" icon={Plus} onClick={() => openDialog({ kind: 'grade' })}>
          Note
        </Button>
      }
    >
      {recent.length ? (
        <ul className="-mx-1 space-y-0.5">
          {recent.map((g) => {
            const s = d.subjectMap.get(g.subjectId);
            return (
              <li key={g.id}>
                <button type="button" onClick={() => openDialog({ kind: 'grade', grade: g })} className="flex w-full items-center gap-3 rounded-xl px-1 py-1.5 text-left hover:bg-raised">
                  <SubjectIcon subject={s} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">{s?.name}</span>
                    <span className="block truncate text-[12.5px] text-ink-3">
                      {g.title} · {formatDate(g.date, 'dayMonth')}
                    </span>
                  </span>
                  <GradeBadge value={g.value} raw={g.raw} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState compact icon={GraduationCap} title="Noch keine Noten" action={<Button size="sm" variant="soft" icon={Plus} onClick={() => openDialog({ kind: 'grade' })}>Erste Note eintragen</Button>} />
      )}
    </Card>
  );
}

function AttentionBanner() {
  const d = useDerived();
  const pending = d.pendingHolidays[0];
  const measure = d.measuresPending[0];
  if (!pending && !measure) return null;
  return (
    <div className="mb-4 space-y-2">
      {pending && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[color-mix(in_oklab,var(--c-warn)_14%,transparent)] px-4 py-3 text-[14px]">
          <RectangleVertical className="size-5 shrink-0 text-warn" aria-hidden />
          <span className="min-w-0 flex-1">
            Die <strong>{pending.holiday.name}</strong> sind vorbei. Wurden eine oder zwei gelbe Karten entfernt?
          </span>
          <Button size="sm" variant="secondary" onClick={() => openDialog({ kind: 'removal', holidayId: pending.holiday.id })}>
            Jetzt eintragen
          </Button>
        </div>
      )}
      {measure && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[color-mix(in_oklab,var(--c-warn)_14%,transparent)] px-4 py-3 text-[14px]">
          <RectangleVertical className="size-5 shrink-0 text-warn" aria-hidden />
          <span className="min-w-0 flex-1">
            Stufe {measure.level} wurde nach einem Kartenabbau erneut erreicht. Bitte bestätige, ob die Maßnahme erneut gilt.
          </span>
          <Link to="/karten" className="inline-flex h-8 items-center rounded-lg border border-line bg-surface px-3 text-[13px] font-semibold">
            Prüfen
          </Link>
        </div>
      )}
    </div>
  );
}

export function Dashboard() {
  useDocumentTitle('Dashboard');
  return (
    <div>
      <Header />
      <AttentionBanner />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <NowHero />
        <AverageCard />
        <TodayCard />
        <HomeworkCard />
        <ExamsCard />
        <WeekCard />
        <HolidayCard />
        <CardsCard />
        <JokersCard />
        <GoalsCard />
        <InsightsCard />
        <RecentGradesCard />
      </div>
    </div>
  );
}
