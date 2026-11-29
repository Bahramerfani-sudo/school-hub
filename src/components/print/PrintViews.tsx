import type { ReactNode } from 'react';
import { ASSESSMENT_TYPES, CARD_CATEGORIES, MEASURES, MEASURE_STATUS_LABEL, PRIORITY_LABEL, HOMEWORK_STATUS_LABEL } from '../../domain/constants';
import { formatDate } from '../../domain/dates';
import { computeSubjectStats, formatAverage, formatGradeValue, overallAverage, sortGradesByDate } from '../../domain/grades';
import { activeRemovals, measureApplies } from '../../domain/cards';
import { compareHomework, homeworkStatus } from '../../domain/planner';
import { useStore } from '../../data/store';
import { useDerived } from '../../lib/hooks';
import { scopeGrades, scopeLabel, type GradeScope } from '../grades/ScopeSelect';

const TYPE_SHORT = Object.fromEntries(ASSESSMENT_TYPES.map((t) => [t.id, t.short]));
const CATEGORY_LABEL = Object.fromEntries(CARD_CATEGORIES.map((c) => [c.id, c.label]));

/** Kopf und Rahmen einer Druckansicht. Wird nur beim Drucken angezeigt. */
export function PrintSheet({ title, scope, children }: { title: string; scope?: string; children: ReactNode }) {
  const profile = useStore((s) => s.data.settings.profile);
  const mode = useStore((s) => s.mode);
  const d = useDerived();
  const who = [profile.name, profile.className && `Klasse ${profile.className}`, profile.school].filter(Boolean).join(', ');
  return (
    <div className="print-only text-[10pt] leading-snug text-black">
      <header className="mb-4 border-b border-black pb-2">
        <h1 className="text-[18pt] font-semibold leading-tight">{title}</h1>
        <p className="mt-0.5">
          {who && <>{who}. </>}
          {scope && <>{scope}. </>}
          Stand: {formatDate(d.today, 'long')}
          {mode === 'demo' && <strong> – Beispieldaten (Demo-Modus)</strong>}
        </p>
      </header>
      {children}
      <footer className="mt-6 border-t border-[#999] pt-1 text-[8pt] text-[#444]">Erstellt mit School Hub. Persönliche Aufzeichnung, lokal gespeichert – kein offizielles Zeugnis- oder Schuldokument.</footer>
    </div>
  );
}

const th = 'border-b border-black px-1.5 py-1 text-left font-semibold';
const td = 'border-b border-[#bbb] px-1.5 py-1 align-top';

/** Notenübersicht für den gewählten Zeitraum. */
export function GradesPrint({ scope }: { scope: GradeScope }) {
  const data = useStore((s) => s.data);
  const g = data.settings.grading;
  const grades = scopeGrades(data.grades, scope, data.settings.terms);
  const stats = computeSubjectStats(data.subjects, grades, g).filter((s) => s.counted || s.count > 0);
  const overall = overallAverage(stats, g);
  return (
    <PrintSheet title="Notenübersicht" scope={scopeLabel(scope, data.settings.terms)}>
      <p className="mb-3">
        Gesamtdurchschnitt: <strong className="tnum">{formatAverage(overall)}</strong> ({g.overallMode === 'grades' ? 'über alle Noten' : 'aus den Fachdurchschnitten'}), {grades.length} {grades.length === 1 ? 'Note' : 'Noten'}.
      </p>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={th}>Fach</th>
            <th className={th}>Noten (Datum, Art)</th>
            <th className={`${th} text-right`}>Anzahl</th>
            <th className={`${th} text-right`}>Durchschnitt</th>
          </tr>
        </thead>
        <tbody>
          {stats.map((s) => (
            <tr key={s.subject.id} className="print-break-avoid">
              <td className={`${td} font-semibold`}>
                {s.subject.name}
                {!s.counted && <span className="block text-[8pt] font-normal">nicht im Gesamtdurchschnitt</span>}
              </td>
              <td className={td}>
                {s.count
                  ? sortGradesByDate(s.grades)
                      .map((x) => `${x.raw || formatGradeValue(x.value)} (${formatDate(x.date, 'short').slice(0, 6)}, ${TYPE_SHORT[x.type] ?? x.type}${x.weight != null && x.weight !== 1 ? `, ×${String(x.weight).replace('.', ',')}` : ''})`)
                      .join('  ·  ')
                  : '–'}
              </td>
              <td className={`${td} text-right tnum`}>{s.count}</td>
              <td className={`${td} text-right font-semibold tnum`}>{formatAverage(s.average)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[8.5pt]">Fachdurchschnitt = Σ(Note × Gewicht) ÷ Σ Gewicht, ungerundet berechnet, auf zwei Nachkommastellen angezeigt. Fächer ohne Noten zählen nicht als 0.</p>
    </PrintSheet>
  );
}

/** Übersicht der gelben Karten, Ferien-Entfernungen und Maßnahmen. */
export function CardsPrint() {
  const data = useStore((s) => s.data);
  const d = useDerived();
  const removals = new Map(activeRemovals(data.cardRemovals).map((r) => [r.id, r]));
  const cards = [...data.cards].sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
  const measures = [...data.measures].sort((a, b) => a.reachedAt.localeCompare(b.reachedAt) || a.level - b.level);
  const st = d.cardStatus;
  return (
    <PrintSheet title="Gelbe Karten">
      <p className="mb-3">
        Aktive Karten: <strong>{st.active} von 10</strong>. Insgesamt erhalten: {d.timeline.total}. Durch Ferien entfernt: {d.timeline.removed}. Aktuelle Stufe: {st.currentLevel ? `${st.currentLevel} – ${MEASURES[st.currentLevel].title}` : 'keine'}.
      </p>
      <h2 className="mb-1 mt-3 text-[12pt] font-semibold">Karten</h2>
      {cards.length ? (
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={th}>Datum</th>
              <th className={th}>Grund</th>
              <th className={th}>Kategorie</th>
              <th className={th}>Fach</th>
              <th className={th}>Lehrkraft</th>
              <th className={th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {cards.map((c) => {
              const r = d.timeline.removedBy.get(c.id);
              const removal = r ? removals.get(r) : undefined;
              return (
                <tr key={c.id} className="print-break-avoid">
                  <td className={`${td} whitespace-nowrap tnum`}>
                    {formatDate(c.date)}
                    {c.time ? `, ${c.time}` : ''}
                  </td>
                  <td className={td}>{c.reason}</td>
                  <td className={td}>{CATEGORY_LABEL[c.category] ?? c.category}</td>
                  <td className={td}>{c.subjectId ? d.subjectName(c.subjectId) : '–'}</td>
                  <td className={td}>{c.teacher || '–'}</td>
                  <td className={td}>{removal ? `entfernt nach den ${removal.holidayName} (${formatDate(removal.date)})` : 'aktiv'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p>Keine gelben Karten eingetragen.</p>
      )}
      {removals.size > 0 && (
        <>
          <h2 className="mb-1 mt-4 text-[12pt] font-semibold">Entfernungen nach den Ferien</h2>
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={th}>Ferien</th>
                <th className={th}>Datum</th>
                <th className={`${th} text-right`}>Entfernte Karten</th>
                <th className={th}>Notiz</th>
              </tr>
            </thead>
            <tbody>
              {[...removals.values()]
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((r) => (
                  <tr key={r.id} className="print-break-avoid">
                    <td className={td}>{r.holidayName}</td>
                    <td className={`${td} tnum`}>{formatDate(r.date)}</td>
                    <td className={`${td} text-right tnum`}>{r.count}</td>
                    <td className={td}>{r.note || '–'}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </>
      )}
      <h2 className="mb-1 mt-4 text-[12pt] font-semibold">Maßnahmen</h2>
      {measures.length ? (
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={th}>Stufe</th>
              <th className={th}>Maßnahme</th>
              <th className={th}>Erreicht am</th>
              <th className={th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {measures.map((m) => (
              <tr key={m.id} className="print-break-avoid">
                <td className={`${td} tnum`}>
                  {m.level}
                  {m.occurrence > 1 ? ` (${m.occurrence}.)` : ''}
                </td>
                <td className={td}>{MEASURES[m.level].title}</td>
                <td className={`${td} tnum`}>{formatDate(m.reachedAt)}</td>
                <td className={td}>{measureApplies(m) ? MEASURE_STATUS_LABEL[m.status] : m.stale ? 'Auslöser entfernt' : m.decision === 'dismissed' ? 'keine erneute Maßnahme' : 'Bestätigung offen'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>Bisher wurde keine Maßnahmenstufe erreicht.</p>
      )}
    </PrintSheet>
  );
}

/** Liste der offenen Hausaufgaben, nach Fälligkeit sortiert. */
export function HomeworkPrint() {
  const data = useStore((s) => s.data);
  const d = useDerived();
  const open = data.homework.filter((h) => homeworkStatus(h, d.today) !== 'erledigt').sort((a, b) => compareHomework(a, b, d.today));
  return (
    <PrintSheet title="Offene Hausaufgaben">
      {open.length ? (
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={`${th} w-8`} aria-label="Erledigt" />
              <th className={th}>Fällig</th>
              <th className={th}>Fach</th>
              <th className={th}>Aufgabe</th>
              <th className={th}>Priorität</th>
              <th className={th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {open.map((h) => (
              <tr key={h.id} className="print-break-avoid">
                <td className={td}>
                  <span className="inline-block size-3.5 border border-black" aria-hidden />
                </td>
                <td className={`${td} whitespace-nowrap tnum`}>{formatDate(h.dueDate, 'weekdayDay')}</td>
                <td className={td}>{d.subjectName(h.subjectId)}</td>
                <td className={td}>
                  <span className="font-semibold">{h.title}</span>
                  {h.description && <span className="block text-[9pt]">{h.description}</span>}
                </td>
                <td className={td}>{PRIORITY_LABEL[h.priority]}</td>
                <td className={td}>{HOMEWORK_STATUS_LABEL[homeworkStatus(h, d.today)]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>Keine offenen Hausaufgaben.</p>
      )}
    </PrintSheet>
  );
}
