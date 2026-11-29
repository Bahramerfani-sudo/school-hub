import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Clock, NotebookPen, Plus, Printer } from 'lucide-react';
import { HOMEWORK_STATUS_LABEL, PRIORITY_LABEL } from '../domain/constants';
import { addDays, diffDays, endOfWeek, formatDate, relativeDay, startOfWeek } from '../domain/dates';
import { compareHomework, homeworkStats, homeworkStatus } from '../domain/planner';
import type { EffectiveHomeworkStatus, Homework, HomeworkStatus, Priority } from '../domain/types';
import { useStore } from '../data/store';
import { setHomeworkStatus } from '../data/actions';
import { useDerived, useDocumentTitle } from '../lib/hooks';
import { cn } from '../lib/cn';
import { openDialog } from '../components/forms/dialogs';
import { PageHeader } from '../components/layout/AppShell';
import { HomeworkPrint } from '../components/print/PrintViews';
import { Badge, Button, Card, EmptyState, ProgressRing, Segmented, Select } from '../components/ui/primitives';
import { SubjectDot } from '../components/ui/bits';

type DateFilter = 'all' | 'today' | 'tomorrow' | 'week' | 'nextweek' | 'overdue';
type Sort = 'due' | 'priority' | 'subject';

function groupOf(h: Homework, today: string): string {
  const st = homeworkStatus(h, today);
  if (st === 'erledigt') return 'Erledigt';
  if (st === 'ueberfaellig') return 'Überfällig';
  const d = diffDays(h.dueDate, today);
  if (d === 0) return 'Heute';
  if (d === 1) return 'Morgen';
  if (h.dueDate <= endOfWeek(today)) return 'Diese Woche';
  return 'Später';
}
const GROUP_ORDER = ['Überfällig', 'Heute', 'Morgen', 'Diese Woche', 'Später', 'Erledigt'];

function Item({ h }: { h: Homework }) {
  const d = useDerived();
  const st = homeworkStatus(h, d.today);
  const s = d.subjectMap.get(h.subjectId);
  const done = st === 'erledigt';
  return (
    <li className="flex items-center gap-3 px-1 py-2.5">
      <button
        type="button"
        onClick={() => setHomeworkStatus(h.id, done ? 'offen' : 'erledigt')}
        className={cn('flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors', done ? 'border-transparent bg-good text-on-good' : 'border-line-strong text-transparent hover:border-accent hover:text-accent')}
        aria-label={done ? `„${h.title}“ wieder öffnen` : `„${h.title}“ als erledigt markieren`}
        aria-pressed={done}
      >
        <Check className="size-3.5" strokeWidth={3} aria-hidden />
      </button>
      <button type="button" onClick={() => openDialog({ kind: 'homework', homework: h })} className="min-w-0 flex-1 text-left">
        <span className={cn('block truncate text-[14.5px] font-semibold', done && 'text-ink-3 line-through')}>{h.title}</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px] text-ink-3">
          <span className="inline-flex items-center gap-1.5">
            <SubjectDot color={s?.color ?? 'var(--c-ink-3)'} className="size-2" />
            {s?.name}
          </span>
          <span>fällig {formatDate(h.dueDate, 'weekdayDay')}</span>
          {h.estimatedMinutes ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3" aria-hidden />
              {h.estimatedMinutes} Min.
            </span>
          ) : null}
        </span>
      </button>
      <span className="hidden shrink-0 sm:block">
        <Select
          aria-label="Status"
          value={h.status}
          onChange={(e) => setHomeworkStatus(h.id, e.target.value as HomeworkStatus)}
          className="h-8 w-36 text-[13px]"
        >
          <option value="offen">Offen</option>
          <option value="in_bearbeitung">In Bearbeitung</option>
          <option value="erledigt">Erledigt</option>
        </Select>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <Badge tone={st === 'ueberfaellig' ? 'bad' : st === 'in_bearbeitung' ? 'accent' : done ? 'good' : 'neutral'}>{st === 'offen' ? relativeDay(h.dueDate, d.today) : HOMEWORK_STATUS_LABEL[st]}</Badge>
        {h.priority === 'hoch' && !done && <Badge tone="warn">Hohe Priorität</Badge>}
      </span>
    </li>
  );
}

export default function HomeworkPage() {
  useDocumentTitle('Hausaufgaben');
  const data = useStore((s) => s.data);
  const d = useDerived();
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState<EffectiveHomeworkStatus | 'all' | 'active'>('active');
  const [subject, setSubject] = useState('');
  const [priority, setPriority] = useState<Priority | ''>('');
  const [date, setDate] = useState<DateFilter>('all');
  const [sort, setSort] = useState<Sort>('due');

  useEffect(() => {
    const id = params.get('id');
    if (!id) return;
    const hw = data.homework.find((h) => h.id === id);
    if (hw) openDialog({ kind: 'homework', homework: hw });
    params.delete('id');
    setParams(params, { replace: true });
  }, [params, setParams, data.homework]);

  const filtered = useMemo(() => {
    const t = d.today;
    return data.homework.filter((h) => {
      const st = homeworkStatus(h, t);
      if (status === 'active' && st === 'erledigt') return false;
      if (status !== 'all' && status !== 'active' && st !== status) return false;
      if (subject && h.subjectId !== subject) return false;
      if (priority && h.priority !== priority) return false;
      if (date === 'today' && h.dueDate !== t) return false;
      if (date === 'tomorrow' && h.dueDate !== addDays(t, 1)) return false;
      if (date === 'week' && (h.dueDate < startOfWeek(t) || h.dueDate > endOfWeek(t))) return false;
      if (date === 'nextweek' && (h.dueDate < addDays(startOfWeek(t), 7) || h.dueDate > addDays(endOfWeek(t), 7))) return false;
      if (date === 'overdue' && st !== 'ueberfaellig') return false;
      return true;
    });
  }, [data.homework, d.today, status, subject, priority, date]);

  const sorted = useMemo(() => {
    const list = [...filtered];
    if (sort === 'due') list.sort((a, b) => compareHomework(a, b, d.today));
    if (sort === 'priority') list.sort((a, b) => ({ hoch: 0, mittel: 1, niedrig: 2 })[a.priority] - ({ hoch: 0, mittel: 1, niedrig: 2 })[b.priority] || a.dueDate.localeCompare(b.dueDate));
    if (sort === 'subject') list.sort((a, b) => d.subjectName(a.subjectId).localeCompare(d.subjectName(b.subjectId), 'de') || a.dueDate.localeCompare(b.dueDate));
    return list;
  }, [filtered, sort, d]);

  const groups = sort === 'due' ? GROUP_ORDER.map((g) => ({ g, items: sorted.filter((h) => groupOf(h, d.today) === g) })).filter((x) => x.items.length) : [{ g: '', items: sorted }];
  const st = homeworkStats(data.homework, d.today);
  const subjects = data.subjects.filter((s) => !s.archived && (s.enrolled || data.homework.some((h) => h.subjectId === s.id)));

  return (
    <div>
      <PageHeader
        className="no-print"
        title="Hausaufgaben"
        description="Überfällig wird automatisch erkannt, sobald das Abgabedatum vorbei und die Aufgabe nicht erledigt ist."
        actions={
          <>
            <Button icon={Printer} onClick={() => window.print()}>
              Drucken
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => openDialog({ kind: 'homework' })}>
              Hausaufgabe eintragen
            </Button>
          </>
        }
      />
      <HomeworkPrint />
      <div className="no-print grid grid-cols-1 gap-4 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0 space-y-4">
          <div className="no-print flex flex-wrap items-center gap-2">
            <Segmented
              label="Status"
              size="sm"
              value={status}
              onChange={setStatus}
              options={[
                { value: 'active', label: 'Nicht erledigt' },
                { value: 'offen', label: 'Offen' },
                { value: 'in_bearbeitung', label: 'In Bearbeitung' },
                { value: 'ueberfaellig', label: 'Überfällig' },
                { value: 'erledigt', label: 'Erledigt' },
                { value: 'all', label: 'Alle' },
              ]}
            />
            <Select aria-label="Zeitraum" value={date} onChange={(e) => setDate(e.target.value as DateFilter)} className="h-8 w-auto text-[13px]">
              <option value="all">Jedes Datum</option>
              <option value="today">Heute fällig</option>
              <option value="tomorrow">Morgen fällig</option>
              <option value="week">Diese Woche</option>
              <option value="nextweek">Nächste Woche</option>
              <option value="overdue">Überfällig</option>
            </Select>
            <Select aria-label="Fach" value={subject} onChange={(e) => setSubject(e.target.value)} className="h-8 w-auto text-[13px]">
              <option value="">Alle Fächer</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <Select aria-label="Priorität" value={priority} onChange={(e) => setPriority(e.target.value as Priority | '')} className="h-8 w-auto text-[13px]">
              <option value="">Jede Priorität</option>
              {(['hoch', 'mittel', 'niedrig'] as Priority[]).map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </Select>
            <Select aria-label="Sortierung" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-8 w-auto text-[13px]">
              <option value="due">Nach Fälligkeit</option>
              <option value="priority">Nach Priorität</option>
              <option value="subject">Nach Fach</option>
            </Select>
          </div>
          {groups.length ? (
            groups.map(({ g, items }) => (
              <Card key={g || 'all'} title={g || undefined} description={g ? `${items.length} ${items.length === 1 ? 'Aufgabe' : 'Aufgaben'}` : undefined}>
                <ul className="-mx-1 divide-y divide-line">
                  {items.map((h) => (
                    <Item key={h.id} h={h} />
                  ))}
                </ul>
              </Card>
            ))
          ) : (
            <Card>
              <EmptyState icon={NotebookPen} title={data.homework.length ? 'Keine Aufgaben für diesen Filter' : 'Noch keine Hausaufgaben'} action={<Button variant="primary" icon={Plus} onClick={() => openDialog({ kind: 'homework' })}>Hausaufgabe eintragen</Button>}>
                {data.homework.length ? 'Ändere die Filter, um weitere Aufgaben zu sehen.' : 'Trage Aufgaben mit Abgabedatum ein – sie erscheinen auch im Dashboard und Kalender.'}
              </EmptyState>
            </Card>
          )}
        </div>
        <aside className="space-y-4">
          <Card title="Statistik">
            <div className="flex items-center gap-4">
              <ProgressRing value={st.completionRate ?? 0} size={84} stroke={8} color="var(--c-good)" label="Erledigungsquote">
                <span className="text-[17px] font-semibold tnum">{st.completionRate == null ? '–' : `${Math.round(st.completionRate * 100)}%`}</span>
              </ProgressRing>
              <div>
                <div className="text-[13px] text-ink-3">Erledigungsquote</div>
                <div className="text-[13px] text-ink-3">{st.onTimeRate != null ? `${Math.round(st.onTimeRate * 100)} % rechtzeitig erledigt` : 'Noch nichts erledigt'}</div>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-[13.5px]">
              {[
                ['Erledigt', st.done],
                ['Offen', st.open],
                ['In Bearbeitung', st.inProgress],
                ['Überfällig', st.overdue],
              ].map(([l, v]) => (
                <div key={l as string}>
                  <dt className="text-ink-3">{l}</dt>
                  <dd className="text-[20px] font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            {st.estimatedOpenMinutes > 0 && <p className="mt-3 text-[13px] text-ink-3">Geschätzter Aufwand offen: {Math.floor(st.estimatedOpenMinutes / 60) ? `${Math.floor(st.estimatedOpenMinutes / 60)} Std. ` : ''}{st.estimatedOpenMinutes % 60} Min.</p>}
          </Card>
        </aside>
      </div>
    </div>
  );
}
