import { useMemo } from 'react';
import { CalendarCheck, CircleCheck, Download, Plus, Printer, RectangleVertical, RotateCcw, Trash2 } from 'lucide-react';
import { CARD_CATEGORIES, CARD_CATEGORY_LABEL, HOLIDAY_RULE_TEXT, MEASURES, MEASURE_LEVELS, MEASURE_STATUS_LABEL } from '../domain/constants';
import { activeHistory, cardsPerMonth, countBy, cumulativeSince, isRemovalHoliday, longestCardFreeStreak, measureApplies } from '../domain/cards';
import { formatDate, formatMonthShort, isoTimestampToDate } from '../domain/dates';
import { termLabel, termsOfYear } from '../domain/grades';
import type { MeasureRecord, MeasureStatus, YellowCard } from '../domain/types';
import { useStore } from '../data/store';
import { decideMeasure, deleteMeasure, saveMeasureDetails, setMeasureStatus, undoRemoval } from '../data/actions';
import { useDerived, useDocumentTitle } from '../lib/hooks';
import { cn } from '../lib/cn';
import { exportCardsCsv } from '../lib/files';
import { openDialog } from '../components/forms/dialogs';
import { PageHeader } from '../components/layout/AppShell';
import { CardsPrint } from '../components/print/PrintViews';
import { Badge, Button, Card, EmptyState, Input, Segmented } from '../components/ui/primitives';
import { SortableTable, SubjectName, type Column } from '../components/ui/bits';
import { CardMeter } from '../components/cards/CardMeter';
import { ChartFrame, CountBars, Donut, SERIES, SimpleLine, StepChart } from '../components/charts/Charts';

const TONE_TEXT: Record<string, string> = {
  none: 'Keine aktiven gelben Karten.',
  calm: 'Aktuell unterhalb der ersten Maßnahmenstufe.',
  notice: 'Maßnahmenstufe 1 von 4 erreicht.',
  warn: 'Maßnahmenstufe 2 von 4 erreicht.',
  high: 'Maßnahmenstufe 3 von 4 erreicht.',
  max: 'Höchste Maßnahmenstufe erreicht.',
};

function StatusHero() {
  const d = useDerived();
  const st = d.cardStatus;
  return (
    <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6" aria-labelledby="cards-status">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="cards-status" className="text-[13px] font-semibold text-ink-3">
            Aktive gelbe Karten
          </h2>
          <div className="mt-1 flex items-baseline gap-3">
            <span className="text-[56px] font-semibold leading-none">{st.active}</span>
            <span className="text-[14px] text-ink-2">von 10 auf der Skala</span>
          </div>
          <p className="mt-2 text-[14px] text-ink-2">{TONE_TEXT[st.tone]}</p>
        </div>
        <dl className="grid min-w-[16rem] grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[14px]">
          <dt className="text-ink-3">Aktuelle Stufe</dt>
          <dd className="font-semibold">{st.currentLevel ? `${st.currentLevel}: ${MEASURES[st.currentLevel].title}` : '–'}</dd>
          <dt className="text-ink-3">Nächste Stufe</dt>
          <dd className="font-semibold">{st.nextLevel ? `${st.nextLevel}: ${MEASURES[st.nextLevel].title}` : 'keine weitere'}</dd>
          {st.toNext != null && (
            <>
              <dt className="text-ink-3">Bis dahin</dt>
              <dd className="font-semibold">{st.toNext === 1 ? 'noch eine Karte' : `noch ${st.toNext} Karten`}</dd>
            </>
          )}
        </dl>
      </div>
      <CardMeter active={st.active} size="lg" className="mt-6" />
    </section>
  );
}

function MeasureItem({ m }: { m: MeasureRecord }) {
  const def = MEASURES[m.level];
  return (
    <li className="rounded-2xl border border-line p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[15px] font-semibold">
              Stufe {m.level}: {def.title}
            </span>
            {m.occurrence > 1 && <Badge tone="warn">erneut erreicht ({m.occurrence}.)</Badge>}
            {m.stale && <Badge>Auslöser entfernt</Badge>}
            {m.decision === 'dismissed' && <Badge>keine erneute Maßnahme</Badge>}
          </div>
          <p className="mt-1 text-[13.5px] text-ink-2">{def.text}</p>
          <p className="mt-1 text-[12.5px] text-ink-3">
            Erreicht am {formatDate(m.reachedAt)}
            {m.startedAt && `, begonnen am ${formatDate(m.startedAt)}`}
            {m.completedAt && `, abgeschlossen am ${formatDate(m.completedAt)}`}
          </p>
        </div>
        {measureApplies(m) && (
          <Segmented
            size="sm"
            label={`Status Stufe ${m.level}`}
            value={m.status}
            onChange={(s: MeasureStatus) => setMeasureStatus(m.id, s)}
            options={(Object.keys(MEASURE_STATUS_LABEL) as MeasureStatus[]).map((s) => ({ value: s, label: MEASURE_STATUS_LABEL[s] }))}
          />
        )}
      </div>
      {m.decision === 'pending' && !m.stale && (
        <div className="mt-3 rounded-xl bg-[color-mix(in_oklab,var(--c-warn)_12%,transparent)] p-3 text-[13.5px]">
          <p>Diese Stufe wurde nach einem Kartenabbau erneut erreicht. Für diesen Sonderfall gibt es keine offizielle Regel. Wurde die Maßnahme erneut angeordnet?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => decideMeasure(m.id, 'confirmed')}>
              Ja, Maßnahme gilt erneut
            </Button>
            <Button size="sm" variant="ghost" onClick={() => decideMeasure(m.id, 'dismissed')}>
              Nein, keine erneute Maßnahme
            </Button>
          </div>
        </div>
      )}
      {measureApplies(m) && (
        <div className="mt-3">
          <label className="sr-only" htmlFor={`m-note-${m.id}`}>
            Notiz zur Maßnahme
          </label>
          <Input id={`m-note-${m.id}`} defaultValue={m.note ?? ''} placeholder="Notiz, z. B. welcher Dienst" onBlur={(e) => e.target.value !== (m.note ?? '') && saveMeasureDetails(m.id, { note: e.target.value })} className="h-9" />
        </div>
      )}
      {m.stale && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-ink-3">
          Die auslösende Karte wurde gelöscht. Der Eintrag bleibt zur Dokumentation erhalten.
          <Button size="sm" variant="ghost" icon={Trash2} onClick={() => deleteMeasure(m.id)}>
            Eintrag löschen
          </Button>
        </div>
      )}
    </li>
  );
}

function Measures() {
  const measures = useStore((s) => s.data.measures);
  const sorted = [...measures].sort((a, b) => b.reachedAt.localeCompare(a.reachedAt) || b.level - a.level);
  const done = measures.filter((m) => m.status === 'abgeschlossen' && measureApplies(m)).length;
  return (
    <Card title="Maßnahmen" description={measures.length ? `${done} abgeschlossen, ${measures.filter((m) => measureApplies(m) && m.status !== 'abgeschlossen').length} offen oder begonnen` : 'Werden automatisch beim Erreichen einer Stufe angelegt – genau einmal.'}>
      {sorted.length ? (
        <ul className="space-y-3">
          {sorted.map((m) => (
            <MeasureItem key={m.id} m={m} />
          ))}
        </ul>
      ) : (
        <EmptyState compact icon={CircleCheck} title="Keine Maßnahmen">
          Bisher wurde keine Maßnahmenstufe erreicht.
        </EmptyState>
      )}
    </Card>
  );
}

function HolidayRemovals() {
  const data = useStore((s) => s.data);
  const d = useDerived();
  const qualifying = data.holidays.filter(isRemovalHoliday).sort((a, b) => a.start.localeCompare(b.start));
  const yearTerms = d.currentTerm ? termsOfYear(data.settings.terms, d.currentTerm.schoolYear) : [];
  const shown = qualifying.filter((h) => yearTerms.length === 0 || h.schoolYear === d.currentTerm?.schoolYear || data.cardRemovals.some((r) => r.holidayId === h.id));
  const pendingIds = new Set(d.pendingHolidays.map((p) => p.holiday.id));
  return (
    <Card title="Gelbe Karten nach den Ferien" description={HOLIDAY_RULE_TEXT + ' Nach den Sommerferien gibt es keine festgelegte Regel.'}>
      <ul className="divide-y divide-line">
        {shown.map((h) => {
          const decision = data.cardRemovals.find((r) => r.holidayId === h.id && !r.undoneAt);
          const undone = data.cardRemovals.filter((r) => r.holidayId === h.id && r.undoneAt);
          const ev = decision ? d.timeline.events.find((e) => e.kind === 'removal' && e.removal.id === decision.id) : undefined;
          const past = h.end < d.today;
          return (
            <li key={h.id} className="flex flex-wrap items-center gap-3 py-3">
              <CalendarCheck className={cn('size-5 shrink-0', decision ? 'text-good' : 'text-ink-3')} aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-semibold">{h.name}</div>
                <div className="text-[12.5px] text-ink-3">
                  {formatDate(h.start)} – {formatDate(h.end)}
                  {undone.length > 0 && `, ${undone.length}× rückgängig gemacht`}
                </div>
              </div>
              {decision ? (
                <>
                  <span className="text-[13.5px]">
                    {decision.count === 0 ? 'Keine Karte entfernt' : `${ev && ev.kind === 'removal' ? ev.effective : decision.count} entfernt`} <span className="text-ink-3">am {formatDate(decision.date)}</span>
                  </span>
                  <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => undoRemoval(decision.id)}>
                    Rückgängig
                  </Button>
                </>
              ) : past ? (
                pendingIds.has(h.id) ? (
                  <Button size="sm" variant="primary" onClick={() => openDialog({ kind: 'removal', holidayId: h.id })}>
                    Entscheidung eintragen
                  </Button>
                ) : (
                  <span className="text-[13px] text-ink-3">Keine aktiven Karten zum Ferienende</span>
                )
              ) : (
                <span className="text-[13px] text-ink-3">{h.start <= d.today ? 'Laufende Ferien' : 'Anstehend'}</span>
              )}
            </li>
          );
        })}
      </ul>
      {!shown.length && <p className="text-[13.5px] text-ink-3">Keine Ferientermine hinterlegt.</p>}
    </Card>
  );
}

function CardsTable() {
  const data = useStore((s) => s.data);
  const d = useDerived();
  const removals = new Map(data.cardRemovals.map((r) => [r.id, r]));
  const terms = new Map(data.settings.terms.map((t) => [t.id, t]));
  const columns: Column<YellowCard>[] = [
    { key: 'date', header: 'Datum', cell: (c) => <span className="tnum">{formatDate(c.date)}{c.time ? `, ${c.time}` : ''}</span>, sortValue: (c) => c.date + (c.time ?? '') },
    { key: 'reason', header: 'Grund', cell: (c) => <span className="block max-w-[16rem] truncate font-medium">{c.reason}</span>, sortValue: (c) => c.reason },
    { key: 'cat', header: 'Kategorie', cell: (c) => <span className="text-ink-2">{CARD_CATEGORY_LABEL[c.category]}</span>, sortValue: (c) => CARD_CATEGORY_LABEL[c.category] },
    { key: 'subject', header: 'Fach', cell: (c) => (c.subjectId ? <SubjectName subject={d.subjectMap.get(c.subjectId)} /> : <span className="text-ink-3">–</span>), sortValue: (c) => d.subjectName(c.subjectId) },
    { key: 'teacher', header: 'Lehrkraft', cell: (c) => c.teacher || <span className="text-ink-3">–</span>, sortValue: (c) => c.teacher ?? '' },
    { key: 'term', header: 'Halbjahr', cell: (c) => <span className="text-ink-3">{termLabel(terms.get(c.termId) ?? null, true)}</span>, sortValue: (c) => c.termId },
    {
      key: 'status',
      header: 'Status',
      cell: (c) => {
        const r = d.timeline.removedBy.get(c.id);
        return r ? <Badge>entfernt ({removals.get(r)?.holidayName})</Badge> : <Badge tone="yellow">aktiv</Badge>;
      },
      sortValue: (c) => (d.timeline.removedBy.has(c.id) ? 1 : 0),
    },
  ];
  return (
    <Card
      title="Alle gelben Karten"
      description="Entfernte Karten bleiben in der Historie erhalten."
      action={
        <Button size="sm" variant="ghost" icon={Download} onClick={exportCardsCsv}>
          CSV
        </Button>
      }
    >
      <SortableTable
        rows={data.cards}
        columns={columns}
        rowKey={(c) => c.id}
        initialSort={{ key: 'date', dir: 'desc' }}
        onRowClick={(c) => openDialog({ kind: 'card', card: c })}
        caption="Gelbe Karten"
        empty={<EmptyState compact icon={RectangleVertical} title="Keine gelben Karten eingetragen">Super – weiter so.</EmptyState>}
      />
    </Card>
  );
}

function Timeline() {
  const data = useStore((s) => s.data);
  const d = useDerived();
  type Item = { date: string; key: string; title: string; detail?: string; tone: 'yellow' | 'good' | 'accent' | 'neutral' };
  const items: Item[] = [];
  for (const e of d.timeline.events) {
    if (e.kind === 'card') items.push({ date: e.date, key: e.card.id, title: `Gelbe Karte: ${e.card.reason}`, detail: `Stand danach: ${e.activeAfter}`, tone: 'yellow' });
    else items.push({ date: e.date, key: e.removal.id, title: `${e.removal.holidayName}: ${e.effective === 0 ? 'keine Karte' : e.effective === 1 ? 'eine Karte' : `${e.effective} Karten`} entfernt`, detail: `Stand danach: ${e.activeAfter}`, tone: 'good' });
  }
  for (const r of data.cardRemovals.filter((x) => x.undoneAt)) items.push({ date: isoTimestampToDate(r.undoneAt as string), key: `${r.id}-u`, title: `Ferien-Entscheidung „${r.holidayName}“ rückgängig gemacht`, tone: 'neutral' });
  for (const m of data.measures) {
    items.push({ date: m.reachedAt, key: `${m.id}-r`, title: `Stufe ${m.level} erreicht: ${MEASURES[m.level].title}`, detail: m.decision === 'dismissed' ? 'keine erneute Maßnahme' : m.decision === 'pending' ? 'Bestätigung offen' : undefined, tone: 'accent' });
    if (m.startedAt) items.push({ date: m.startedAt, key: `${m.id}-s`, title: `Maßnahme begonnen: ${MEASURES[m.level].title}`, tone: 'neutral' });
    if (m.completedAt) items.push({ date: m.completedAt, key: `${m.id}-c`, title: `Maßnahme abgeschlossen: ${MEASURES[m.level].title}`, tone: 'good' });
  }
  items.sort((a, b) => b.date.localeCompare(a.date));
  const DOT = { yellow: 'bg-yellow-card', good: 'bg-good', accent: 'bg-accent', neutral: 'bg-ink-3' };
  return (
    <Card title="Chronologische Ereignisübersicht">
      {items.length ? (
        <ol className="relative ml-2 border-l border-line">
          {items.slice(0, 60).map((it) => (
            <li key={it.key} className="relative pb-4 pl-5 last:pb-0">
              <span className={cn('absolute -left-[5px] top-1.5 size-2.5 rounded-full ring-4 ring-[var(--c-surface)]', DOT[it.tone])} aria-hidden />
              <div className="text-[12.5px] text-ink-3 tnum">{formatDate(it.date, 'medium')}</div>
              <div className="text-[14px] font-medium">{it.title}</div>
              {it.detail && <div className="text-[12.5px] text-ink-3">{it.detail}</div>}
            </li>
          ))}
        </ol>
      ) : (
        <EmptyState compact title="Noch keine Ereignisse" />
      )}
    </Card>
  );
}

function CardStats() {
  const data = useStore((s) => s.data);
  const d = useDerived();
  const cards = data.cards;
  const perMonth = cardsPerMonth(cards).map((m) => ({ label: formatMonthShort(m.month), count: m.count }));
  const perTerm = data.settings.terms.map((t) => ({ label: termLabel(t, true), count: cards.filter((c) => c.termId === t.id).length })).filter((x, i, arr) => x.count > 0 || arr.slice(i).some((y) => y.count > 0));
  const bySubject = countBy(cards, (c) => (c.subjectId ? d.subjectName(c.subjectId) : 'Ohne Fach / Pause'));
  const catIndex = new Map(CARD_CATEGORIES.map((c, i) => [c.id, i]));
  const byCat = countBy(cards, (c) => c.category).map((r) => ({ key: r.key, label: CARD_CATEGORY_LABEL[r.key as YellowCard['category']], value: r.count, color: SERIES[catIndex.get(r.key as YellowCard['category']) ?? 7] }));
  const history = activeHistory(d.timeline).map((p) => ({ x: p.date, label: formatDate(p.date, 'dayMonth'), value: p.active }));
  const yearStart = d.yearTerms[0]?.start ?? data.settings.trackingStart;
  const cumulative = useMemo(() => cumulativeSince(cards, yearStart, d.today).map((m) => ({ x: formatMonthShort(m.month), value: m.total })), [cards, yearStart, d.today]);
  const empty = cards.length ? null : { title: 'Keine gelben Karten', text: 'Hier erscheinen Statistiken, sobald Karten eingetragen sind.' };
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <ChartFrame title="Verlauf des aktiven Kartenstands" description="Hilfslinien bei den Maßnahmenstufen 3, 5, 8 und 10." empty={history.length ? null : empty} table={{ columns: ['Datum', 'Aktive Karten'], rows: history.map((h) => [h.label, h.value]) }}>
        <StepChart points={history} />
      </ChartFrame>
      <ChartFrame title="Häufigste Regelverstöße" description="Anteil der Kategorien (persönliche Dokumentation)." height={200} empty={empty} table={{ columns: ['Kategorie', 'Anzahl'], rows: byCat.map((c) => [c.label, c.value]) }}>
        <Donut rows={byCat} centerLabel="Karten" />
      </ChartFrame>
      <ChartFrame title="Gelbe Karten pro Monat" description="Vergleich der Monate." empty={empty} table={{ columns: ['Monat', 'Anzahl'], rows: perMonth.map((m) => [m.label, m.count]) }}>
        <CountBars rows={perMonth} color="var(--c-warn)" />
      </ChartFrame>
      <ChartFrame title="Entwicklung seit Schuljahresbeginn" description="Insgesamt erhaltene Karten, kumuliert." empty={empty} table={{ columns: ['Monat', 'Summe'], rows: cumulative.map((m) => [m.x, m.value]) }}>
        <SimpleLine points={cumulative} color="var(--c-warn)" label="Karten gesamt" />
      </ChartFrame>
      <ChartFrame title="Pro Schulhalbjahr" empty={empty} table={{ columns: ['Halbjahr', 'Anzahl'], rows: perTerm.map((m) => [m.label, m.count]) }}>
        <CountBars rows={perTerm} color="var(--c-warn)" />
      </ChartFrame>
      <ChartFrame title="Pro Fach" empty={empty} table={{ columns: ['Fach', 'Anzahl'], rows: bySubject.map((m) => [m.key, m.count]) }}>
        <CountBars rows={bySubject.map((b) => ({ label: b.key.length > 10 ? `${b.key.slice(0, 9)}…` : b.key, count: b.count, detail: b.key }))} color="var(--c-warn)" />
      </ChartFrame>
    </div>
  );
}

export default function YellowCards() {
  useDocumentTitle('Gelbe Karten');
  const data = useStore((s) => s.data);
  const d = useDerived();
  const streak = longestCardFreeStreak(data.cards, d.today, data.settings.trackingStart);
  const reached = data.measures.filter((m) => measureApplies(m)).length;
  return (
    <div>
      <PageHeader
        className="no-print"
        title="Gelbe Karten"
        description="Bei einem Regelverstoß kann eine gelbe Karte eingetragen werden. Maßnahmen folgen ausschließlich den offiziellen Stufen 3, 5, 8 und 10."
        actions={
          <>
            <Button icon={Printer} onClick={() => window.print()}>
              Drucken
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => openDialog({ kind: 'card' })}>
              Gelbe Karte eintragen
            </Button>
          </>
        }
      />
      <CardsPrint />
      <div className="no-print">
      {d.pendingHolidays.map((p) => (
        <div key={p.holiday.id} className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-[color-mix(in_oklab,var(--c-warn)_14%,transparent)] px-4 py-3 text-[14px]">
          <span className="flex-1">
            Die <strong>{p.holiday.name}</strong> sind vorbei. Zum Ferienende waren {p.activeAtEnd} {p.activeAtEnd === 1 ? 'Karte' : 'Karten'} aktiv. Wurden eine oder zwei entfernt?
          </span>
          <Button size="sm" variant="secondary" onClick={() => openDialog({ kind: 'removal', holidayId: p.holiday.id })}>
            Entscheidung eintragen
          </Button>
        </div>
      ))}
      <div className="space-y-4">
        <StatusHero />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {[
            ['Aktiv', d.cardStatus.active],
            ['Insgesamt erhalten', d.timeline.total],
            ['Durch Ferien entfernt', d.timeline.removed],
            ['Maßnahmenstufen erreicht', reached],
            [d.daysSinceLastCard.hasCards ? 'Seit der letzten Karte' : 'Ohne Karte seit Start', `${d.daysSinceLastCard.days} ${d.daysSinceLastCard.days === 1 ? 'Tag' : 'Tage'}`],
            ['Längster Zeitraum ohne Karte', `${streak.days} ${streak.days === 1 ? 'Tag' : 'Tage'}`],
          ].map(([label, value]) => (
            <div key={label as string} className="rounded-2xl border border-line bg-surface px-4 py-3">
              <div className="text-[12.5px] font-medium text-ink-3">{label}</div>
              <div className="mt-1 text-[22px] font-semibold">{value}</div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Measures />
          <div className="space-y-4">
            <HolidayRemovals />
            <Card title="Offizielle Maßnahmenstufen">
              <ol className="space-y-3">
                {MEASURE_LEVELS.map((l) => (
                  <li key={l} className="flex gap-3">
                    <span className={cn('flex h-9 w-7 shrink-0 items-center justify-center rounded-[5px] text-[13px] font-bold', d.cardStatus.active >= l ? 'bg-yellow-card text-yellow-ink' : 'bg-sunken text-ink-3')}>{l}</span>
                    <div>
                      <div className="text-[14px] font-semibold">{MEASURES[l].title}</div>
                      <div className="text-[13px] text-ink-2">{MEASURES[l].text}</div>
                    </div>
                  </li>
                ))}
              </ol>
            </Card>
          </div>
        </div>
        <CardsTable />
        <h2 className="pt-2 text-[17px] font-semibold">Statistiken</h2>
        <CardStats />
        <Timeline />
      </div>
      </div>
    </div>
  );
}
