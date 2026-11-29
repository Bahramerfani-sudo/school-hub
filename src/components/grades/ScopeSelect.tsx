import { useSearchParams } from 'react-router-dom';
import { schoolYears, termLabel } from '../../domain/grades';
import type { Grade, Term } from '../../domain/types';
import { Select } from '../ui/primitives';

export type GradeScope = { kind: 'term'; termId: string } | { kind: 'year'; schoolYear: string } | { kind: 'all' };

export function encodeScope(s: GradeScope): string {
  return s.kind === 'term' ? `term:${s.termId}` : s.kind === 'year' ? `year:${s.schoolYear}` : 'all';
}

export function decodeScope(raw: string | null, current: Term | null): GradeScope {
  if (raw === 'all') return { kind: 'all' };
  if (raw?.startsWith('term:')) return { kind: 'term', termId: raw.slice(5) };
  if (raw?.startsWith('year:')) return { kind: 'year', schoolYear: raw.slice(5) };
  return current ? { kind: 'term', termId: current.id } : { kind: 'all' };
}

export function scopeGrades(grades: Grade[], scope: GradeScope, terms: Term[]): Grade[] {
  if (scope.kind === 'all') return grades;
  if (scope.kind === 'term') return grades.filter((g) => g.termId === scope.termId);
  const ids = new Set(terms.filter((t) => t.schoolYear === scope.schoolYear).map((t) => t.id));
  return grades.filter((g) => ids.has(g.termId));
}

export function scopeLabel(scope: GradeScope, terms: Term[]): string {
  if (scope.kind === 'all') return 'Gesamter Zeitraum';
  if (scope.kind === 'year') return `Schuljahr ${scope.schoolYear}`;
  return termLabel(terms.find((t) => t.id === scope.termId) ?? null);
}

/** Zeitraum-Auswahl, die in der Adresse gespeichert wird (bleibt beim Wechsel der Reiter erhalten). */
export function useGradeScope(current: Term | null): [GradeScope, (s: GradeScope) => void] {
  const [params, setParams] = useSearchParams();
  const scope = decodeScope(params.get('zeitraum'), current);
  const set = (s: GradeScope) => {
    const next = new URLSearchParams(params);
    next.set('zeitraum', encodeScope(s));
    setParams(next, { replace: true });
  };
  return [scope, set];
}

export function ScopeSelect({ scope, onChange, terms }: { scope: GradeScope; onChange: (s: GradeScope) => void; terms: Term[] }) {
  return (
    <Select aria-label="Zeitraum" value={encodeScope(scope)} onChange={(e) => onChange(decodeScope(e.target.value, null))} className="h-9 min-w-[13rem]">
      {[...terms]
        .sort((a, b) => a.start.localeCompare(b.start))
        .map((t) => (
          <option key={t.id} value={`term:${t.id}`}>
            {termLabel(t)}
          </option>
        ))}
      {schoolYears(terms).map((y) => (
        <option key={y} value={`year:${y}`}>
          Schuljahr {y}
        </option>
      ))}
      <option value="all">Gesamter Zeitraum</option>
    </Select>
  );
}
