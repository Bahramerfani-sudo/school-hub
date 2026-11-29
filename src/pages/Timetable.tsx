import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ClipboardList, Clock, NotebookPen, Pencil, Plus, Printer, Repeat } from 'lucide-react';
import { GROUP_CATEGORY_LABEL, LESSON_CHANGE_LABEL } from '../domain/constants';
import { addDays, formatDate, formatDuration, minutesOf, startOfWeek, weekdayName, weekdayOf, zonedParts } from '../domain/dates';
import { dayInfo, isoWeek } from '../domain/calendar';
import { breaks, daySlots, groupOptions, hasTime, liveStatus, resolveSlot, sortedPeriods, type Slot, type SlotEntry } from '../domain/timetable';
import type { GroupCategory } from '../domain/types';
import { useStore } from '../data/store';
import { setElective, setLanguage, updateSettings } from '../data/actions';
import { useDerived, useDocumentTitle, useMediaQuery, useNow } from '../lib/hooks';
import { cn } from '../lib/cn';
import { openDialog } from '../components/forms/dialogs';
import { PageHeader } from '../components/layout/AppShell';
import { PrintSheet } from '../components/print/PrintViews';
import { Badge, Button, Card, IconButton, ScrollX, Segmented, Switch } from '../components/ui/primitives';
import { Menu } from '../components/ui/Menu';
import { EntryFlags, Meta, entryLabel } from '../components/timetable/TimetableBits';

function EntryRow({ entry, color, compact, onClick }: { entry: SlotEntry; color: string; compact?: boolean; onClick?: () => void }) {
  const dim = entry.membership === 'other' || entry.cancelled;
  const optional = entry.membership === 'unknown' && entry.groupCategory === 'support';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={cn('flex w-full min-w-0 items-start gap-2.5 rounded-xl text-left disabled:cursor-default', compact ? 'p-1.5' : 'p-2.5', onClick && 'hover:bg-raised', dim && 'opacity-50')}
    >
      <span className={cn('shrink-0 rounded-full', compact ? 'mt-1 h-3.5 w-1' : 'mt-0.5 h-9 w-1')} style={{ background: color }} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className={cn('flex flex-wrap items-center gap-1.5 font-semibold', compact ? 'text-[13px]' : 'text-[14.5px]', entry.cancelled && 'line-through')}>
          <span className="truncate">{entry.title}</span>
          {!compact && entry.groupCategory && <Badge tone={entry.membership === 'mine' ? 'accent' : 'neutral'}>{entry.membership === 'mine' ? 'Meine Gruppe' : optional ? 'Optional' : GROUP_CATEGORY_LABEL[entry.groupCategory]}</Badge>}
        </span>
        <Meta teacher={entry.teacher} room={entry.room} roomChanged={entry.roomChanged} className={compact ? 'text-[11.5px]' : undefined} />
        {!compact && (entry.originalTeacher || entry.originalRoom) && (
          <span className="block text-[12px] text-ink-3">
            statt {[entry.originalTeacher, entry.originalRoom].filter(Boolean).join(', ')}
          </span>
        )}
      </span>
      {!compact && <EntryFlags entry={entry} />}
    </button>
  );
}

function GroupPicker({ category }: { category: GroupCategory }) {
  const lessons = useStore((s) => s.data.lessons);
  const options = groupOptions(lessons, category);
  if (category === 'support') return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {options.map((o) => (
        <Button key={o.option} size="sm" variant="secondary" onClick={() => (category === 'language' ? setLanguage(o.option) : setElective(o.option))}>
          {o.label}
        </Button>
      ))}
    </div>
  );
}

function DayView({ date, edit }: { date: string; edit: boolean }) {
  const d = useDerived();
  const data = useStore((s) => s.data);
  const now = useNow(1000);
  const info = dayInfo(date, data.holidays, data.events);
  const slots = useMemo(() => (info.kind === 'school' || edit ? daySlots(date, d.timetable) : []), [date, d.timetable, info.kind, edit]);
  const live = liveStatus(now, d.timetable);
  const isToday = date === d.today;
  const nowMin = zonedParts(now).minutes;
  const brs = breaks(data.periods);
  const exams = data.exams.filter((e) => e.date === date || e.makeupDate === date);
  const hw = data.homework.filter((h) => h.dueDate === date && h.status !== 'erledigt');

  if (info.kind !== 'school' && !edit) {
    return (
      <Card>
        <div className="py-10 text-center">
          <p className="font-display text-[22px] font-semibold">{info.label}</p>
          <p className="mt-1 text-[14px] text-ink-3">An diesem Tag findet kein regulärer Unterricht statt.</p>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-2">
      {isToday && live.next && !live.current && (
        <p className="flex items-center gap-2 px-1 text-[13.5px] text-ink-2">
          <Clock className="size-4 text-accent" aria-hidden />
          Nächste Stunde in <strong className="tnum">{formatDuration(live.next.start - now, { seconds: true })}</strong>: {entryLabel(live.next.slot)}
        </p>
      )}
      {slots.map((slot) => {
        const current = isToday && slot.period.start && slot.period.end && nowMin >= minutesOf(slot.period.start) && nowMin < minutesOf(slot.period.end) && slot.counts;
        const br = brs.find((b) => b.after.id === slot.period.id);
        const subjectIds = new Set(slot.entries.map((e) => e.subjectId));
        const slotExams = exams.filter((e) => subjectIds.has(e.subjectId) && slot.attended?.subjectId === e.subjectId);
        const slotHw = hw.filter((h) => slot.attended?.subjectId === h.subjectId);
        return (
          <div key={slot.period.id}>
            <section className={cn('rounded-[20px] border bg-surface p-3 sm:p-4', current ? 'border-transparent shadow-[0_0_0_2px_var(--c-accent)]' : 'border-line')} aria-label={slot.period.label}>
              <div className="flex items-start gap-3">
                <div className="w-20 shrink-0 pt-1.5">
                  <button type="button" disabled={!edit} onClick={() => openDialog({ kind: 'period', period: slot.period })} className={cn('text-left', edit && 'hover:text-accent')}>
                    <span className="block text-[13px] font-semibold">{slot.period.label}</span>
                    <span className="block text-[12.5px] text-ink-3 tnum">{slot.period.start ? `${slot.period.start}–${slot.period.end}` : 'Zeit unbekannt'}</span>
                  </button>
                  {current && <Badge tone="accent" className="mt-1.5">Jetzt</Badge>}
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  {slot.entries.length ? (
                    slot.entries.map((e) => (
                      <EntryRow
                        key={e.key}
                        entry={e}
                        color={(e.subjectId && d.subjectMap.get(e.subjectId)?.color) || 'var(--c-ink-3)'}
                        onClick={edit ? (e.lesson ? () => openDialog({ kind: 'lesson', lesson: e.lesson! }) : e.change ? () => openDialog({ kind: 'change', change: e.change! }) : undefined) : e.change ? () => openDialog({ kind: 'change', change: e.change! }) : undefined}
                      />
                    ))
                  ) : (
                    <p className="p-2.5 text-[13.5px] text-ink-3">Kein Unterricht eingetragen</p>
                  )}
                  {slot.unresolvedGroup && (
                    <div className="px-2.5 pb-1 text-[13px] text-ink-3">
                      Alternativgruppen ({GROUP_CATEGORY_LABEL[slot.unresolvedGroup]}) – zählt als eine Stunde. Deine Gruppe wählen:
                      <GroupPicker category={slot.unresolvedGroup} />
                    </div>
                  )}
                  {(slotExams.length > 0 || slotHw.length > 0) && (
                    <div className="flex flex-wrap gap-1.5 px-2.5 pt-1">
                      {slotExams.map((e) => (
                        <button key={e.id} type="button" onClick={() => openDialog({ kind: 'examDetail', examId: e.id })} className="inline-flex items-center gap-1 rounded-lg bg-accent-soft px-2 py-1 text-[12.5px] font-semibold text-accent">
                          <ClipboardList className="size-3.5" aria-hidden />
                          {e.type === 'test' ? 'Test' : 'Klassenarbeit'}: {e.title}
                        </button>
                      ))}
                      {slotHw.map((h) => (
                        <button key={h.id} type="button" onClick={() => openDialog({ kind: 'homework', homework: h })} className="inline-flex items-center gap-1 rounded-lg bg-sunken px-2 py-1 text-[12.5px] font-semibold text-ink-2">
                          <NotebookPen className="size-3.5" aria-hidden />
                          {h.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="no-print flex shrink-0 flex-col gap-1">
                  {edit ? (
                    <IconButton icon={Plus} label={`Unterricht im ${slot.period.label} hinzufügen`} size="sm" onClick={() => openDialog({ kind: 'lesson', defaults: { weekday: weekdayOf(date), periodId: slot.period.id } })} />
                  ) : (
                    <Menu
                      label="Änderung eintragen"
                      items={(['ausfall', 'vertretung', 'raum', 'zusatz'] as const).map((t) => ({
                        label: `${LESSON_CHANGE_LABEL[t]} eintragen`,
                        icon: Repeat,
                        onSelect: () => openDialog({ kind: 'change', defaults: { date, periodId: slot.period.id, type: t, lessonId: slot.attended?.lesson?.id ?? null } }),
                      }))}
                    />
                  )}
                </div>
              </div>
            </section>
            {br && (
              <div className="flex items-center gap-3 px-4 py-1.5 text-[12.5px] text-ink-3" aria-label={`Pause von ${br.start} bis ${br.end}`}>
                <span className="h-px flex-1 bg-line" aria-hidden />
                Pause {br.start}–{br.end} ({br.minutes} Min.)
                <span className="h-px flex-1 bg-line" aria-hidden />
              </div>
            )}
          </div>
        );
      })}
      {edit && (
        <Button variant="ghost" icon={Plus} onClick={() => openDialog({ kind: 'period' })}>
          Block hinzufügen
        </Button>
      )}
    </div>
  );
}

function WeekGrid({ monday, edit, abstract }: { monday: string; edit: boolean; abstract?: boolean }) {
  const d = useDerived();
  const data = useStore((s) => s.data);
  const now = useNow(30_000);
  const compact = !useMediaQuery('(min-width: 900px)');
  const periods = sortedPeriods(data.periods);
  const days = Array.from({ length: 5 }, (_, i) => addDays(monday, i));
  const nowMin = zonedParts(now).minutes;

  return (
    <ScrollX label="Wochenplan" className="rounded-[20px] border border-line bg-surface scrollbar-thin print-break-avoid">
      <div className="grid min-w-[600px] grid-cols-[72px_repeat(5,minmax(0,1fr))] md:min-w-0">
        <div className="border-b border-line" />
        {days.map((date, i) => {
          const info = dayInfo(date, data.holidays, data.events);
          const isToday = !abstract && date === d.today;
          return (
            <div key={date} className={cn('border-b border-l border-line px-2 py-2.5 text-center', isToday && 'bg-accent-soft')}>
              <div className={cn('text-[13px] font-semibold', isToday && 'text-accent')}>{weekdayName(i + 1, compact)}</div>
              {!abstract && <div className="text-[12px] text-ink-3 tnum">{formatDate(date, 'dayMonth')}</div>}
              {!abstract && info.kind !== 'school' && info.kind !== 'weekend' && <div className="mt-0.5 truncate text-[11px] font-semibold text-warn">{info.label}</div>}
            </div>
          );
        })}
        {periods.map((p) => (
          <div key={p.id} className="contents">
            <div className="border-b border-line px-2 py-2">
              <div className="text-[12.5px] font-semibold">{p.label.replace(' Block', '')}</div>
              <div className="text-[11px] leading-tight text-ink-3 tnum">{p.start ? `${p.start} ${p.end}` : 'Zeit ?'}</div>
            </div>
            {days.map((date, i) => {
              const info = abstract ? null : dayInfo(date, data.holidays, data.events);
              const slot: Slot = abstract ? resolveSlot(null, i + 1, p, d.timetable) : resolveSlot(date, i + 1, p, d.timetable);
              const off = info && info.kind !== 'school';
              const current = !abstract && date === d.today && !off && p.start && p.end && nowMin >= minutesOf(p.start) && nowMin < minutesOf(p.end) && slot.counts;
              const exam = abstract ? undefined : data.exams.find((e) => (e.date === date || e.makeupDate === date) && slot.attended?.subjectId === e.subjectId);
              const hwCount = abstract ? 0 : data.homework.filter((h) => h.dueDate === date && h.status !== 'erledigt' && slot.attended?.subjectId === h.subjectId).length;
              return (
                <div key={date} className={cn('relative min-h-[64px] border-b border-l border-line p-1', off && 'bg-sunken/60', current && 'shadow-[inset_0_0_0_2px_var(--c-accent)]')}>
                  {off ? null : slot.entries.length ? (
                    <div className="space-y-0.5">
                      {slot.entries.map((e) => (
                        <EntryRow
                          key={e.key}
                          compact
                          entry={e}
                          color={(e.subjectId && d.subjectMap.get(e.subjectId)?.color) || 'var(--c-ink-3)'}
                          onClick={edit && e.lesson ? () => openDialog({ kind: 'lesson', lesson: e.lesson! }) : !edit && e.change ? () => openDialog({ kind: 'change', change: e.change! }) : undefined}
                        />
                      ))}
                    </div>
                  ) : edit ? (
                    <button type="button" onClick={() => openDialog({ kind: 'lesson', defaults: { weekday: i + 1, periodId: p.id } })} className="no-print flex h-full min-h-[52px] w-full items-center justify-center rounded-lg text-ink-3 hover:bg-raised hover:text-accent" aria-label={`Unterricht am ${weekdayName(i + 1)} im ${p.label} hinzufügen`}>
                      <Plus className="size-4" aria-hidden />
                    </button>
                  ) : null}
                  {(exam || hwCount > 0) && (
                    <div className="mt-0.5 flex flex-wrap gap-0.5 px-1">
                      {exam && (
                        <button type="button" onClick={() => openDialog({ kind: 'examDetail', examId: exam.id })} className="rounded-md bg-accent px-1.5 text-[10.5px] font-bold text-accent-ink">
                          {exam.type === 'test' ? 'Test' : 'KA'}
                        </button>
                      )}
                      {hwCount > 0 && <span className="rounded-md bg-sunken px-1.5 text-[10.5px] font-bold text-ink-2">{hwCount} HA</span>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </ScrollX>
  );
}

function ChangesList({ from, to }: { from: string; to: string }) {
  const data = useStore((s) => s.data);
  const d = useDerived();
  const list = data.lessonChanges.filter((c) => c.date >= from && c.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  if (!list.length) return null;
  const periods = new Map(data.periods.map((p) => [p.id, p]));
  return (
    <Card title="Änderungen in diesem Zeitraum" className="mt-4">
      <ul className="divide-y divide-line">
        {list.map((c) => {
          const lesson = c.lessonId ? data.lessons.find((l) => l.id === c.lessonId) : null;
          return (
            <li key={c.id}>
              <button type="button" onClick={() => openDialog({ kind: 'change', change: c })} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-left text-[14px] hover:text-accent">
                <Badge tone={c.type === 'ausfall' ? 'bad' : c.type === 'zusatz' ? 'accent' : 'warn'}>{LESSON_CHANGE_LABEL[c.type]}</Badge>
                <span className="font-semibold">
                  {formatDate(c.date, 'weekdayDay')}, {periods.get(c.periodId)?.label}
                </span>
                <span className="text-ink-3">
                  {[lesson?.title ?? (c.subjectId ? d.subjectName(c.subjectId) : c.title), c.room && `Raum ${c.room}`, c.teacher && `Lehrkraft ${c.teacher}`].filter(Boolean).join(', ')}
                  {c.note ? ` – ${c.note}` : ''}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export default function Timetable() {
  useDocumentTitle('Stundenplan');
  const d = useDerived();
  const settings = useStore((s) => s.data.settings);
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [view, setView] = useState<'day' | 'week' | null>(null);
  const effectiveView = view ?? (isDesktop ? 'week' : 'day');
  // Am Wochenende startet die Ansicht mit der kommenden Schulwoche
  const [date, setDate] = useState(() => (weekdayOf(d.today) >= 6 ? addDays(d.today, 8 - weekdayOf(d.today)) : d.today));
  const [edit, setEdit] = useState(false);
  const monday = startOfWeek(date);
  const step = effectiveView === 'week' ? 7 : 1;
  const langOptions = groupOptions(useStore((s) => s.data.lessons), 'language');

  return (
    <div>
      <PageHeader
        className="no-print"
        title="Stundenplan"
        description="Dein persönlicher Plan mit Lehrkräften und Räumen. Alternativgruppen zählen immer nur als eine Stunde."
        actions={
          <>
            <Button variant={edit ? 'primary' : 'secondary'} icon={Pencil} onClick={() => setEdit((v) => !v)} aria-pressed={edit}>
              {edit ? 'Fertig' : 'Bearbeiten'}
            </Button>
            <Button
              icon={Printer}
              onClick={() => {
                setView('week');
                setTimeout(() => window.print(), 50);
              }}
            >
              Drucken
            </Button>
          </>
        }
      />

      <div className="no-print mb-4 flex flex-wrap items-center gap-3">
        <Segmented label="Ansicht" value={effectiveView} onChange={(v) => setView(v)} options={[{ value: 'day', label: 'Tag' }, { value: 'week', label: 'Woche' }]} />
        <div className="flex items-center gap-1">
          <IconButton icon={ChevronLeft} label={effectiveView === 'week' ? 'Vorherige Woche' : 'Vorheriger Tag'} onClick={() => setDate(addDays(date, -step))} />
          <Button size="sm" variant="ghost" onClick={() => setDate(d.today)}>
            Heute
          </Button>
          <IconButton icon={ChevronRight} label={effectiveView === 'week' ? 'Nächste Woche' : 'Nächster Tag'} onClick={() => setDate(addDays(date, step))} />
        </div>
        <span className="text-[14px] font-semibold">
          {effectiveView === 'week' ? `KW ${isoWeek(monday)}: ${formatDate(monday, 'dayMonth')} – ${formatDate(addDays(monday, 4), 'dayMonth')}` : formatDate(date, 'long')}
        </span>
        <div className="w-full sm:ml-auto sm:w-auto sm:min-w-[15rem]">
          <Switch
            checked={settings.showAllGroups}
            onChange={(v) => updateSettings((s) => ({ ...s, showAllGroups: v }))}
            label="Alle Gruppen anzeigen"
            description="Sonst nur deine gewählten Gruppen"
          />
        </div>
      </div>

      {(settings.groups.language == null || settings.groups.elective == null) && (
        <div className="no-print mb-4 rounded-2xl bg-accent-soft px-4 py-3 text-[14px]">
          {settings.groups.language == null && (
            <div>
              <strong>Fremdsprache wählen:</strong>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {langOptions.map((o) => (
                  <Button key={o.option} size="sm" variant="secondary" onClick={() => setLanguage(o.option)}>
                    {o.label} ({o.detail.split(' · ')[0]})
                  </Button>
                ))}
              </div>
            </div>
          )}
          {settings.groups.elective == null && (
            <div className={settings.groups.language == null ? 'mt-3' : ''}>
              <strong>Wahlpflichtkurs wählen:</strong>
              <GroupPicker category="elective" />
            </div>
          )}
        </div>
      )}

      {edit && <p className="no-print mb-3 rounded-2xl border border-dashed border-line-strong px-4 py-3 text-[13.5px] text-ink-2">Bearbeitungsmodus: Tippe auf eine Stunde, um sie zu ändern, auf „+“, um Unterricht hinzuzufügen, oder auf eine Blockzeit, um Unterrichtszeiten anzupassen. Änderungen gelten für jede Woche.</p>}

      <div className="no-print">{effectiveView === 'week' ? <WeekGrid monday={monday} edit={edit} /> : <DayView date={date} edit={edit} />}</div>
      <div className="no-print">
        <ChangesList from={effectiveView === 'week' ? monday : date} to={effectiveView === 'week' ? addDays(monday, 4) : date} />
      </div>

      <PrintSheet title="Stundenplan">
        <WeekGrid monday={monday} edit={false} abstract />
        <p className="mt-2 text-[9pt]">Pausen: {breaks(useStore.getState().data.periods).map((b) => `${b.start}–${b.end}`).join(', ')}. {useStore.getState().data.periods.filter((x) => !hasTime(x)).map((x) => `${x.label}: Uhrzeit nicht bekannt.`).join(' ')}</p>
      </PrintSheet>
    </div>
  );
}
