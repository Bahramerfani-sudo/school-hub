import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { CalendarClock, ClipboardList, FileText, Pencil, RotateCcw, Ticket, Trash2 } from 'lucide-react';
import { JOKER_TYPE_LABEL } from '../domain/constants';
import { formatDate, relativeDay } from '../domain/dates';
import { termLabel } from '../domain/grades';
import { jokerState, jokerStats } from '../domain/jokers';
import type { JokerType, JokerUsage, Term } from '../domain/types';
import { useStore } from '../data/store';
import { deleteJoker, revokeJoker } from '../data/actions';
import { useDerived, useDocumentTitle } from '../lib/hooks';
import { cn } from '../lib/cn';
import { openDialog } from '../components/forms/dialogs';
import { PageHeader } from '../components/layout/AppShell';
import { Badge, Button, Card, EmptyState, Select } from '../components/ui/primitives';
import { ConfirmDialog } from '../components/ui/Dialog';
import { SortableTable, SubjectName, type Column } from '../components/ui/bits';

const PALETTE: Record<JokerType, { a: string; b: string }> = {
  klassenarbeit: { a: '#3a5cf0', b: '#191c5a' },
  test: { a: '#0f8f99', b: '#123047' },
};

function JokerCard({ type, term, usage, available }: { type: JokerType; term: Term | null; usage: JokerUsage | null; available: boolean }) {
  const d = useDerived();
  const ref = useRef<HTMLDivElement>(null);
  const [confirm, setConfirm] = useState(false);
  const Icon = type === 'test' ? ClipboardList : FileText;
  const onMove = (e: ReactPointerEvent) => {
    const el = ref.current;
    if (!el || e.pointerType !== 'mouse' || document.documentElement.classList.contains('reduce-motion')) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty('--rx', `${(-y * 8).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${(x * 10).toFixed(2)}deg`);
    el.style.setProperty('--foil-angle', `${Math.round(200 + x * 120)}deg`);
  };
  const reset = () => {
    ref.current?.style.setProperty('--rx', '0deg');
    ref.current?.style.setProperty('--ry', '0deg');
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-full max-w-[300px] [perspective:900px]">
        <div
          ref={ref}
          onPointerMove={onMove}
          onPointerLeave={reset}
          className={cn(
            'relative aspect-[5/7] w-full overflow-hidden rounded-[22px] p-5 transition-[transform,filter] duration-300 ease-out [transform:rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))]',
            available ? 'joker-foil text-white shadow-[0_24px_48px_-24px_rgb(20_30_90/0.6)]' : 'border border-line bg-raised text-ink',
          )}
          style={{ ['--joker-a' as string]: PALETTE[type].a, ['--joker-b' as string]: PALETTE[type].b }}
          aria-label={`${JOKER_TYPE_LABEL[type]}: ${available ? 'verfügbar' : 'benutzt'}`}
          role="img"
        >
          {available && <div className="joker-pattern absolute inset-0 opacity-60" aria-hidden />}
          <div className="relative flex h-full flex-col">
            <div className="flex items-start justify-between">
              <span className={cn('text-[12px] font-semibold', available ? 'text-white/75' : 'text-ink-3')}>{term ? termLabel(term, true) : 'Kein Halbjahr'}</span>
              <Icon className={cn('size-5', available ? 'text-white/85' : 'text-ink-3')} aria-hidden />
            </div>
            <div className="flex flex-1 flex-col items-center justify-center">
              <span className={cn('font-display text-[96px] font-bold leading-none', available ? 'text-white' : 'text-ink-3/40')} aria-hidden>
                J
              </span>
              <span className={cn('mt-1 font-display text-[22px] font-semibold', !available && 'text-ink-2')}>{type === 'test' ? 'Test' : 'Klassenarbeit'}</span>
            </div>
            {available ? (
              <div className="rounded-xl bg-white/14 px-3 py-2 text-[13px] backdrop-blur-sm">
                <span className="font-semibold">Verfügbar</span>
                <span className="block text-white/75">Für einmaliges Nachschreiben in diesem Halbjahr.</span>
              </div>
            ) : usage ? (
              <div className="space-y-0.5 text-[12.5px]">
                <div className="truncate text-[14px] font-semibold">{usage.title}</div>
                <div className="text-ink-3">{d.subjectName(usage.subjectId)}</div>
                <div className="text-ink-3">Ursprünglich: {formatDate(usage.originalDate)}</div>
                <div className="text-ink-3">Nachschreiben: {usage.makeupDate ? formatDate(usage.makeupDate) : 'noch offen'}</div>
              </div>
            ) : (
              <p className="text-[12.5px] text-ink-3">Lege die Halbjahre in den Einstellungen fest.</p>
            )}
          </div>
          {!available && usage && (
            <div className="pointer-events-none absolute right-4 top-1/3 -rotate-12 rounded-lg border-2 border-bad px-3 py-1 text-[15px] font-bold uppercase tracking-wide text-bad" aria-hidden>
              Eingelöst
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {available ? (
          <Button variant="primary" icon={Ticket} onClick={() => openDialog({ kind: 'joker', type })}>
            Joker einsetzen
          </Button>
        ) : usage ? (
          <>
            <Button icon={Pencil} onClick={() => openDialog({ kind: 'joker', usage })}>
              Bearbeiten
            </Button>
            <Button variant="ghost" icon={RotateCcw} onClick={() => setConfirm(true)}>
              Versehentlich markiert
            </Button>
          </>
        ) : null}
      </div>
      {usage && (
        <ConfirmDialog
          open={confirm}
          onClose={() => setConfirm(false)}
          title="Joker-Nutzung zurücknehmen?"
          confirmLabel="Nutzung zurücknehmen"
          onConfirm={() => revokeJoker(usage.id, 'Versehentlich als benutzt markiert')}
        >
          Der {JOKER_TYPE_LABEL[type]} ist danach wieder verfügbar. Die Korrektur bleibt in der Historie sichtbar.
        </ConfirmDialog>
      )}
    </div>
  );
}

export default function Jokers() {
  useDocumentTitle('Joker');
  const data = useStore((s) => s.data);
  const d = useDerived();
  const [termId, setTermId] = useState(d.currentTerm?.id ?? data.settings.terms[0]?.id ?? '');
  const term = data.settings.terms.find((t) => t.id === termId) ?? null;
  const state = jokerState(term?.id ?? null, data.jokers);
  const stats = jokerStats(data.jokers, data.settings.terms, d.today);
  const terms = new Map(data.settings.terms.map((t) => [t.id, t]));
  const available = (['klassenarbeit', 'test'] as const).filter((t) => jokerState(d.currentTerm?.id ?? null, data.jokers)[t].available).length;
  const [del, setDel] = useState<JokerUsage | null>(null);

  const columns: Column<JokerUsage>[] = [
    { key: 'term', header: 'Halbjahr', cell: (u) => termLabel(terms.get(u.termId) ?? null, true), sortValue: (u) => terms.get(u.termId)?.start ?? '' },
    { key: 'type', header: 'Joker', cell: (u) => (u.type === 'test' ? 'Test' : 'Klassenarbeit'), sortValue: (u) => u.type },
    { key: 'subject', header: 'Fach', cell: (u) => <SubjectName subject={d.subjectMap.get(u.subjectId)} />, sortValue: (u) => d.subjectName(u.subjectId) },
    { key: 'title', header: 'Titel', cell: (u) => <span className="block max-w-[14rem] truncate">{u.title}</span>, sortValue: (u) => u.title },
    { key: 'orig', header: 'Ursprünglich', cell: (u) => <span className="tnum">{formatDate(u.originalDate)}</span>, sortValue: (u) => u.originalDate },
    { key: 'used', header: 'Eingesetzt', cell: (u) => <span className="tnum">{formatDate(u.usedAt)}</span>, sortValue: (u) => u.usedAt },
    { key: 'makeup', header: 'Nachschreiben', cell: (u) => <span className="tnum">{u.makeupDate ? formatDate(u.makeupDate) : '–'}</span>, sortValue: (u) => u.makeupDate ?? '' },
    { key: 'status', header: 'Status', cell: (u) => (u.revokedAt ? <Badge title={u.revokeNote}>zurückgenommen</Badge> : <Badge tone="accent">benutzt</Badge>), sortValue: (u) => (u.revokedAt ? 1 : 0) },
    {
      key: 'actions',
      header: '',
      cell: (u) => (
        <button type="button" onClick={(e) => { e.stopPropagation(); setDel(u); }} className="rounded-lg p-1.5 text-ink-3 hover:bg-sunken hover:text-bad" aria-label="Eintrag löschen">
          <Trash2 className="size-4" aria-hidden />
        </button>
      ),
      align: 'right',
    },
  ];

  return (
    <div>
      <PageHeader
        title="Joker"
        description="Pro Schulhalbjahr erhältst du je einen Joker für eine Klassenarbeit und einen für einen Test, um nachzuschreiben. Mit jedem neuen Halbjahr gibt es neue Joker."
        actions={
          <Select aria-label="Halbjahr" value={termId} onChange={(e) => setTermId(e.target.value)} className="h-10 min-w-[13rem]">
            {data.settings.terms.map((t) => (
              <option key={t.id} value={t.id}>
                {termLabel(t)}
                {t.id === d.currentTerm?.id ? ' (aktuell)' : ''}
              </option>
            ))}
          </Select>
        }
      />
      <div className="grid grid-cols-1 gap-8 rounded-[28px] border border-line bg-surface px-4 py-8 sm:grid-cols-2 sm:px-8">
        <JokerCard type="klassenarbeit" term={term} usage={state.klassenarbeit.usage} available={state.klassenarbeit.available} />
        <JokerCard type="test" term={term} usage={state.test.usage} available={state.test.available} />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ['Verfügbar (aktuelles Halbjahr)', `${available} von 2`],
          ['Verbraucht insgesamt', stats.usedTotal],
          ['Fächer mit Joker', stats.bySubject.length],
          ['Kommende Nachschreibtermine', stats.upcomingMakeups.length],
        ].map(([l, v]) => (
          <div key={l as string} className="rounded-2xl border border-line bg-surface px-4 py-3">
            <div className="text-[12.5px] font-medium text-ink-3">{l}</div>
            <div className="mt-1 text-[22px] font-semibold">{v}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Nutzung pro Halbjahr">
          <ul className="space-y-2 text-[13.5px]">
            {stats.perTerm.map((p) => (
              <li key={p.termId} className="flex items-center justify-between gap-2">
                <span className={cn(p.termId === d.currentTerm?.id && 'font-semibold')}>{termLabel(terms.get(p.termId) ?? null, true)}</span>
                <span className="flex gap-1.5">
                  <Badge tone={p.klassenarbeit ? 'accent' : 'neutral'}>KA {p.klassenarbeit ? 'benutzt' : 'frei'}</Badge>
                  <Badge tone={p.test ? 'accent' : 'neutral'}>Test {p.test ? 'benutzt' : 'frei'}</Badge>
                </span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Nutzung pro Schuljahr">
          <ul className="space-y-2 text-[13.5px]">
            {stats.perYear.map((y) => (
              <li key={y.schoolYear} className="flex justify-between">
                <span>Schuljahr {y.schoolYear}</span>
                <span className="text-ink-3">
                  <strong className="text-ink">{y.used}</strong> benutzt, {y.available} verfügbar
                </span>
              </li>
            ))}
          </ul>
          {stats.bySubject.length > 0 && (
            <>
              <h3 className="mb-2 mt-4 text-[13px] font-semibold text-ink-3">Fächer, in denen Joker verwendet wurden</h3>
              <ul className="space-y-1.5 text-[13.5px]">
                {stats.bySubject.map((s) => (
                  <li key={s.subjectId} className="flex justify-between">
                    <SubjectName subject={d.subjectMap.get(s.subjectId)} />
                    <span className="font-semibold tnum">{s.count}×</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
        <Card title="Kommende Nachschreibtermine">
          {stats.upcomingMakeups.length ? (
            <ul className="space-y-2">
              {stats.upcomingMakeups.map((u) => (
                <li key={u.id} className="flex items-center gap-3 text-[13.5px]">
                  <CalendarClock className="size-4 shrink-0 text-accent" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">
                    <strong>{u.title}</strong> <span className="text-ink-3">({d.subjectName(u.subjectId)})</span>
                  </span>
                  <span className="shrink-0 text-ink-3">
                    {formatDate(u.makeupDate)}, {relativeDay(u.makeupDate as string, d.today)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13.5px] text-ink-3">Keine anstehenden Nachschreibtermine.</p>
          )}
        </Card>
      </div>

      <Card className="mt-4" title="Historie aller Joker" description="Alte Joker bleiben erhalten – auch zurückgenommene Nutzungen.">
        <SortableTable
          rows={data.jokers}
          columns={columns}
          rowKey={(u) => u.id}
          initialSort={{ key: 'used', dir: 'desc' }}
          onRowClick={(u) => !u.revokedAt && openDialog({ kind: 'joker', usage: u })}
          empty={<EmptyState compact icon={Ticket} title="Noch kein Joker eingesetzt" />}
        />
      </Card>
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} title="Joker-Eintrag endgültig löschen?" danger confirmLabel="Löschen" onConfirm={() => del && deleteJoker(del.id)}>
        Der Eintrag verschwindet aus der Historie. Zum Korrigieren einer versehentlichen Nutzung ist „Versehentlich markiert“ meist die bessere Wahl. Du kannst das Löschen rückgängig machen.
      </ConfirmDialog>
    </div>
  );
}
