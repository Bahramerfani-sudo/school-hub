import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarClock, ChevronLeft, ChevronRight, ClipboardList, NotebookPen, Plus, RectangleVertical, Star, TreePalm, Bell, PartyPopper, CalendarDays } from 'lucide-react';
import { EVENT_CATEGORY_LABEL, MEASURES } from '../domain/constants';
import { addDays, addMonths, endOfWeek, formatDate, parseISO, startOfWeek, weekdayName } from '../domain/dates';
import { dayInfo, isoWeek, monthGrid, publicHolidaysBetween, sortedHolidays } from '../domain/calendar';
import { daySlots } from '../domain/timetable';
import type { AppData, ISODate } from '../domain/types';
import { useStore } from '../data/store';
import { useDerived, useDocumentTitle, useMediaQuery } from '../lib/hooks';
import { cn } from '../lib/cn';
import { openDialog, type DialogRequest } from '../components/forms/dialogs';
import { PageHeader } from '../components/layout/AppShell';
import { Badge, Button, Card, IconButton, Segmented } from '../components/ui/primitives';
import { entryLabel, slotColor } from '../components/timetable/TimetableBits';

type Kind = 'termin' | 'erinnerung' | 'veranstaltung' | 'unterrichtsfrei' | 'hausaufgabe' | 'pruefung' | 'nachschreiben' | 'ferien' | 'feiertag' | 'massnahme';

interface CalItem {
  id: string;
  kind: Kind;
  title: string;
  date: ISODate;
  end?: ISODate;
  time?: string | null;
  color: string;
  open?: DialogRequest;
  done?: boolean;
}

const FILTERS: { id: Kind[]; label: string }[] = [
  { id: ['termin', 'erinnerung', 'veranstaltung', 'unterrichtsfrei'], label: 'Termine' },
  { id: ['hausaufgabe'], label: 'Hausaufgaben' },
  { id: ['pruefung', 'nachschreiben'], label: 'Prüfungen' },
  { id: ['ferien', 'feiertag'], label: 'Ferien & Feiertage' },
  { id: ['massnahme'], label: 'Maßnahmen' },
];

const LEGEND_LABEL: Partial<Record<Kind, string>> = { termin: 'Termin', veranstaltung: 'Schulveranstaltung', erinnerung: 'Erinnerung', feiertag: 'Feiertag', ferien: 'Ferien', massnahme: 'Maßnahme' };

const KIND_ICON: Record<Kind, typeof Star> = {
  termin: CalendarDays,
  erinnerung: Bell,
  veranstaltung: PartyPopper,
  unterrichtsfrei: TreePalm,
  hausaufgabe: NotebookPen,
  pruefung: ClipboardList,
  nachschreiben: CalendarClock,
  ferien: TreePalm,
  feiertag: Star,
  massnahme: RectangleVertical,
};

function collect(data: AppData, from: ISODate, to: ISODate, subjectColor: (id: string) => string, subjectName: (id: string) => string): CalItem[] {
  const items: CalItem[] = [];
  const inRange = (a: ISODate, b: ISODate = a) => a <= to && b >= from;
  for (const e of data.events) {
    if (!inRange(e.date, e.endDate ?? e.date)) continue;
    items.push({ id: `ev-${e.id}`, kind: e.category, title: e.title, date: e.date, end: e.endDate ?? undefined, time: e.allDay ? null : e.time, color: e.category === 'veranstaltung' ? 'var(--series-7)' : e.category === 'erinnerung' ? 'var(--series-5)' : e.category === 'unterrichtsfrei' ? 'var(--series-3)' : 'var(--series-1)', open: { kind: 'event', event: e } });
  }
  for (const h of data.homework) if (inRange(h.dueDate)) items.push({ id: `hw-${h.id}`, kind: 'hausaufgabe', title: `${subjectName(h.subjectId)}: ${h.title}`, date: h.dueDate, color: subjectColor(h.subjectId), open: { kind: 'homework', homework: h }, done: h.status === 'erledigt' });
  for (const x of data.exams) {
    if (inRange(x.date)) items.push({ id: `ex-${x.id}`, kind: 'pruefung', title: `${x.type === 'test' ? 'Test' : 'KA'} ${subjectName(x.subjectId)}: ${x.title}`, date: x.date, time: x.time, color: subjectColor(x.subjectId), open: { kind: 'examDetail', examId: x.id } });
    if (x.makeupDate && inRange(x.makeupDate)) items.push({ id: `mk-${x.id}`, kind: 'nachschreiben', title: `Nachschreiben: ${x.title}`, date: x.makeupDate, time: x.makeupTime, color: subjectColor(x.subjectId), open: { kind: 'examDetail', examId: x.id } });
  }
  for (const j of data.jokers) {
    if (j.revokedAt || !j.makeupDate || !inRange(j.makeupDate)) continue;
    if (j.examId && data.exams.find((x) => x.id === j.examId)?.makeupDate === j.makeupDate) continue;
    items.push({ id: `jk-${j.id}`, kind: 'nachschreiben', title: `Nachschreiben (Joker): ${j.title}`, date: j.makeupDate, time: j.makeupTime, color: subjectColor(j.subjectId), open: { kind: 'joker', usage: j } });
  }
  for (const h of data.holidays) if (inRange(h.start, h.end)) items.push({ id: `ho-${h.id}`, kind: 'ferien', title: h.name, date: h.start, end: h.end, color: 'var(--series-3)', open: { kind: 'holiday', holiday: h } });
  for (const p of publicHolidaysBetween(from, to)) items.push({ id: `ph-${p.date}`, kind: 'feiertag', title: p.name, date: p.date, color: 'var(--series-2)' });
  for (const m of data.measures) {
    if (m.stale || m.decision === 'dismissed') continue;
    if (inRange(m.reachedAt)) items.push({ id: `mr-${m.id}`, kind: 'massnahme', title: `Stufe ${m.level} erreicht: ${MEASURES[m.level].title}`, date: m.reachedAt, color: 'var(--c-yellow)' });
    if (m.completedAt && inRange(m.completedAt)) items.push({ id: `mc-${m.id}`, kind: 'massnahme', title: `Abgeschlossen: ${MEASURES[m.level].title}`, date: m.completedAt, color: 'var(--c-yellow)' });
  }
  return items;
}

function itemsOn(items: CalItem[], date: ISODate): CalItem[] {
  return items
    .filter((i) => date >= i.date && date <= (i.end ?? i.date))
    .sort((a, b) => Number(!!a.end) - Number(!!b.end) || (a.time ?? '').localeCompare(b.time ?? ''));
}

function Pill({ item, compact }: { item: CalItem; compact?: boolean }) {
  const I = KIND_ICON[item.kind];
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (item.open) openDialog(item.open);
      }}
      disabled={!item.open}
      className={cn('flex w-full min-w-0 items-center gap-1.5 rounded-md text-left disabled:cursor-default', compact ? 'px-1 py-px text-[11.5px]' : 'px-2 py-1.5 text-[13.5px] hover:bg-raised', item.done && 'text-ink-3')}
      title={item.title}
    >
      {compact ? <span className={cn('size-1.5 shrink-0 rounded-full', item.done && 'opacity-50')} style={{ background: item.color }} aria-hidden /> : <I className={cn('size-4 shrink-0', item.done && 'opacity-50')} style={{ color: item.color }} aria-hidden />}
      {!compact && item.time && <span className="shrink-0 text-ink-3 tnum">{item.time}</span>}
      <span className={cn('truncate', item.done && 'line-through')}>{item.title}</span>
    </button>
  );
}

function MonthView({ cursor, items, onPick }: { cursor: ISODate; items: CalItem[]; onPick: (d: ISODate) => void }) {
  const d = useDerived();
  const data = useStore((s) => s.data);
  const { y, m } = parseISO(cursor);
  const weeks = monthGrid(y, m);
  const compact = !useMediaQuery('(min-width: 640px)');
  return (
    <div className="overflow-hidden rounded-[20px] border border-line bg-surface">
      <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] border-b border-line">
        {[1, 2, 3, 4, 5, 6, 7].map((wd) => (
          <div key={wd} className="px-2 py-2 text-center text-[12.5px] font-semibold text-ink-3">
            {weekdayName(wd, true)}
          </div>
        ))}
      </div>
      {weeks.map((week) => (
        <div key={week[0]} className="grid grid-cols-[repeat(7,minmax(0,1fr))]">
          {week.map((date) => {
            const inMonth = parseISO(date).m === m;
            const info = dayInfo(date, data.holidays, data.events);
            const dayItems = itemsOn(items, date).filter((i) => i.kind !== 'ferien');
            const isToday = date === d.today;
            const shade = info.kind === 'holiday' || info.kind === 'publicHoliday' || info.kind === 'free';
            return (
              <div
                key={date}
                onClick={() => onPick(date)}
                className={cn('min-h-[78px] cursor-pointer border-b border-l border-line p-1 text-left first:border-l-0 hover:bg-raised has-[button:focus-visible]:bg-accent-soft sm:min-h-[112px] sm:p-1.5', !inMonth && 'bg-sunken/50 text-ink-3', shade && inMonth && 'bg-[color-mix(in_oklab,var(--series-3)_8%,transparent)]')}
              >
                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPick(date);
                    }}
                    className={cn('inline-flex size-6 items-center justify-center rounded-full text-[12.5px] font-semibold tnum outline-none focus-visible:ring-2 focus-visible:ring-accent', isToday && 'bg-accent text-accent-ink')}
                    aria-label={`${formatDate(date, 'long')}${info.label ? `, ${info.label}` : ''}, ${dayItems.length === 1 ? '1 Eintrag' : `${dayItems.length} Einträge`} – Tagesansicht`}
                    aria-current={isToday ? 'date' : undefined}
                  >
                    {parseISO(date).d}
                  </button>
                  {!compact && info.kind !== 'school' && info.kind !== 'weekend' && <span className="truncate text-[10.5px] font-semibold text-ink-3">{info.label}</span>}
                </div>
                <div className="mt-0.5 space-y-px">
                  {compact ? (
                    <div className="flex flex-wrap gap-0.5 px-0.5">
                      {dayItems.slice(0, 4).map((i) => (
                        <span key={i.id} className="size-1.5 rounded-full" style={{ background: i.color }} />
                      ))}
                    </div>
                  ) : (
                    <>
                      {dayItems.slice(0, 3).map((i) => (
                        <Pill key={i.id} item={i} compact />
                      ))}
                      {dayItems.length > 3 && <span className="block px-1 text-[11px] font-semibold text-ink-3">+{dayItems.length - 3} weitere</span>}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function WeekView({ cursor, items, onPick }: { cursor: ISODate; items: CalItem[]; onPick: (d: ISODate) => void }) {
  const d = useDerived();
  const data = useStore((s) => s.data);
  const days = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(cursor), i));
  return (
    <div className="grid grid-cols-1 gap-2 md:grid-cols-7">
      {days.map((date, i) => {
        const info = dayInfo(date, data.holidays, data.events);
        const list = itemsOn(items, date);
        return (
          <section key={date} className={cn('min-h-[120px] rounded-2xl border p-2', date === d.today ? 'border-transparent bg-accent-soft' : 'border-line bg-surface')}>
            <button type="button" onClick={() => onPick(date)} className="mb-1 w-full px-1 text-left">
              <span className="text-[12.5px] font-semibold text-ink-3">{weekdayName(i + 1)}</span>
              <span className="block text-[16px] font-semibold tnum">{formatDate(date, 'dayMonth')}</span>
              {info.kind !== 'school' && info.kind !== 'weekend' && <span className="block truncate text-[11.5px] text-ink-3">{info.label}</span>}
            </button>
            <div className="space-y-0.5">
              {list.filter((x) => x.kind !== 'ferien').map((it) => (
                <Pill key={it.id} item={it} />
              ))}
              {!list.filter((x) => x.kind !== 'ferien').length && <p className="px-2 text-[12.5px] text-ink-3">–</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function DayView({ date, items }: { date: ISODate; items: CalItem[] }) {
  const d = useDerived();
  const data = useStore((s) => s.data);
  const info = dayInfo(date, data.holidays, data.events);
  const list = itemsOn(items, date);
  const slots = info.kind === 'school' ? daySlots(date, d.timetable).filter((s) => s.counts || s.entries.length) : [];
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px]">
      <Card
        title={formatDate(date, 'long')}
        description={info.label ?? `Kalenderwoche ${isoWeek(date)}`}
        action={
          <Button size="sm" variant="soft" icon={Plus} onClick={() => openDialog({ kind: 'event', defaults: { date } })}>
            Termin
          </Button>
        }
      >
        {list.length ? (
          <div className="-mx-2 space-y-0.5">
            {list.map((it) => (
              <Pill key={it.id} item={it} />
            ))}
          </div>
        ) : (
          <p className="text-[14px] text-ink-3">Keine Einträge an diesem Tag.</p>
        )}
      </Card>
      <Card title="Stundenplan">
        {slots.length ? (
          <ol className="space-y-1.5">
            {slots.map((s) => (
              <li key={s.period.id} className="flex items-center gap-3 text-[13.5px]">
                <span className="w-14 shrink-0 text-[12px] text-ink-3 tnum">{s.period.start ?? s.period.label}</span>
                <span className="h-5 w-1 rounded-full" style={{ background: slotColor(s, d.subjectMap) }} aria-hidden />
                <span className={cn('truncate font-medium', s.attended?.cancelled && 'line-through opacity-60')}>{entryLabel(s) || (s.optionalOnly ? 'Förderunterricht (optional)' : '–')}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-[13.5px] text-ink-3">{info.kind === 'school' ? 'Kein Unterricht eingetragen.' : 'Kein regulärer Unterricht.'}</p>
        )}
      </Card>
    </div>
  );
}

export default function CalendarPage() {
  useDocumentTitle('Kalender');
  const data = useStore((s) => s.data);
  const d = useDerived();
  const [params, setParams] = useSearchParams();
  const view = (params.get('view') as 'month' | 'week' | 'day') || 'month';
  const cursor = params.get('date') || d.today;
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const set = (next: { view?: string; date?: string }) => {
    const p = new URLSearchParams(params);
    if (next.view) p.set('view', next.view);
    if (next.date) p.set('date', next.date);
    setParams(p, { replace: true });
  };
  const range = useMemo(() => {
    if (view === 'day') return { from: cursor, to: cursor };
    if (view === 'week') return { from: startOfWeek(cursor), to: endOfWeek(cursor) };
    const { y, m } = parseISO(cursor);
    const weeks = monthGrid(y, m);
    return { from: weeks[0][0], to: weeks[weeks.length - 1][6] };
  }, [view, cursor]);
  const all = useMemo(
    () => collect(data, range.from, range.to, (id) => d.subjectMap.get(id)?.color ?? 'var(--c-ink-3)', (id) => d.subjectName(id)),
    [data, range, d],
  );
  const items = all.filter((i) => !FILTERS.some((f) => f.id.includes(i.kind) && hidden.has(f.label)));
  const move = (dir: -1 | 1) => set({ date: view === 'month' ? addMonths(cursor, dir) : addDays(cursor, view === 'week' ? 7 * dir : dir) });
  const title = view === 'month' ? formatDate(cursor, 'monthYear') : view === 'week' ? `KW ${isoWeek(cursor)}: ${formatDate(startOfWeek(cursor), 'dayMonth')} – ${formatDate(endOfWeek(cursor), 'dayMonth')}` : formatDate(cursor, 'long');
  const upcomingHolidays = sortedHolidays(data.holidays).filter((h) => h.end >= d.today).slice(0, 6);

  return (
    <div>
      <PageHeader
        title="Kalender"
        description="Termine, Hausaufgaben, Prüfungen, Nachschreibtermine, Schulferien in Mecklenburg-Vorpommern und gesetzliche Feiertage."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => openDialog({ kind: 'event', defaults: { date: view === 'day' ? cursor : d.today } })}>
            Termin eintragen
          </Button>
        }
      />
      <div className="no-print mb-4 flex flex-wrap items-center gap-3">
        <Segmented label="Ansicht" value={view} onChange={(v) => set({ view: v })} options={[{ value: 'month', label: 'Monat' }, { value: 'week', label: 'Woche' }, { value: 'day', label: 'Tag' }]} />
        <div className="flex items-center gap-1">
          <IconButton icon={ChevronLeft} label="Zurück" onClick={() => move(-1)} />
          <Button size="sm" variant="ghost" onClick={() => set({ date: d.today })}>
            Heute
          </Button>
          <IconButton icon={ChevronRight} label="Weiter" onClick={() => move(1)} />
        </div>
        <h2 className="text-[16px] font-semibold">{title}</h2>
      </div>
      <div className="no-print mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Kategorien filtern">
        {FILTERS.map((f) => {
          const off = hidden.has(f.label);
          return (
            <button
              key={f.label}
              type="button"
              aria-pressed={!off}
              onClick={() =>
                setHidden((h) => {
                  const n = new Set(h);
                  if (n.has(f.label)) n.delete(f.label);
                  else n.add(f.label);
                  return n;
                })
              }
              className={cn('h-8 rounded-full border px-3 text-[13px] font-semibold transition-colors', off ? 'border-line text-ink-3 line-through' : 'border-transparent bg-accent-soft text-accent')}
            >
              {f.label}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          {view === 'month' && <MonthView cursor={cursor} items={items} onPick={(date) => set({ view: 'day', date })} />}
          {view === 'week' && <WeekView cursor={cursor} items={items} onPick={(date) => set({ view: 'day', date })} />}
          {view === 'day' && <DayView date={cursor} items={items} />}
        </div>
        <aside className="space-y-4">
          <Card title="Ferien-Countdown">
            {d.holiday ? (
              <div>
                <p className="text-[13.5px] text-ink-3">{d.holiday.holiday.name}</p>
                <p className="mt-1 flex items-baseline gap-2">
                  <span className="text-[40px] font-semibold leading-none">{d.holiday.daysUntil}</span>
                  <span className="text-[14px] text-ink-2">{d.holiday.daysUntil === 1 ? 'Tag' : 'Tage'}</span>
                </p>
                <p className="mt-1 text-[13px] text-ink-3">davon {d.holiday.schoolDays} {d.holiday.schoolDays === 1 ? 'Schultag' : 'Schultage'} (inklusive heute, falls Schultag)</p>
              </div>
            ) : (
              <p className="text-[13.5px] text-ink-3">Keine künftigen Ferien hinterlegt – die Anzeige ist erst mit vollständigen Ferienterminen möglich.</p>
            )}
          </Card>
          <Card title="Nächste Ferien" description="Allgemein bildende Schulen, Mecklenburg-Vorpommern">
            <ul className="space-y-2 text-[13.5px]">
              {upcomingHolidays.map((h) => (
                <li key={h.id}>
                  <button type="button" onClick={() => set({ view: 'month', date: h.start })} className="flex w-full items-start justify-between gap-2 text-left hover:text-accent">
                    <span className="font-medium">{h.name}</span>
                    <span className="shrink-0 text-ink-3 tnum">
                      {formatDate(h.start, 'dayMonth')}
                      {h.end !== h.start && ` – ${formatDate(h.end, 'dayMonth')}`}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" icon={Plus} onClick={() => openDialog({ kind: 'holiday' })}>
                Ferien ergänzen
              </Button>
              <Badge>{EVENT_CATEGORY_LABEL.unterrichtsfrei}: über „Termin eintragen“</Badge>
            </div>
          </Card>
          {view !== 'day' && (
            <Card title="Legende">
              <ul className="space-y-1.5 text-[13px]">
                {(['termin', 'veranstaltung', 'erinnerung', 'feiertag', 'ferien', 'massnahme'] as Kind[]).map((k) => {
                  const I = KIND_ICON[k];
                  const label = LEGEND_LABEL[k];
                  return (
                    <li key={k} className="flex items-center gap-2 text-ink-2">
                      <I className="size-4 text-ink-3" aria-hidden /> {label}
                    </li>
                  );
                })}
                <li className="text-ink-3">Hausaufgaben und Prüfungen in Fachfarbe.</li>
              </ul>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
