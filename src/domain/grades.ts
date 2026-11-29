import type { AssessmentType, Grade, GradingSettings, ID, ISODate, Subject, Term } from './types';

export const GRADE_MIN = 1;
export const GRADE_MAX = 6;
const EPS = 1e-9;

// ---------------------------------------------------------------------------
// Eingabe & Darstellung
// ---------------------------------------------------------------------------

export type ParseResult = { ok: true; value: number; raw: string } | { ok: false; error: string };

export interface ParseOptions {
  plusMinus: { enabled: boolean; plus: number; minus: number };
  allowDecimals: boolean;
}

/**
 * Wandelt eine Noteneingabe in einen Notenwert um.
 * Erlaubt: "1"–"6"; mit Plus/Minus "2+", "3-" (1+ und 6- sind nicht möglich);
 * mit Dezimalnoten "2,5" / "2.25" sowie Zwischennoten "2-3" (= 2,5).
 */
export function parseGradeInput(input: string, opts: ParseOptions): ParseResult {
  const s = input.trim().replace(/\s+/g, '').replace(/[−–]/g, '-');
  if (!s) return { ok: false, error: 'Bitte eine Note eingeben.' };

  if (/^[1-6]$/.test(s)) return { ok: true, value: Number(s), raw: s };

  const pm = /^([1-6])([+-])$/.exec(s);
  if (pm) {
    if (!opts.plusMinus.enabled) {
      return { ok: false, error: 'Plus- und Minusnoten sind deaktiviert (Einstellungen → Noten).' };
    }
    const base = Number(pm[1]);
    const value = pm[2] === '+' ? base - opts.plusMinus.plus : base + opts.plusMinus.minus;
    if (value < GRADE_MIN - EPS || value > GRADE_MAX + EPS) {
      return { ok: false, error: `${s} liegt außerhalb des Notenbereichs 1 bis 6.` };
    }
    return { ok: true, value: roundTo(value, 4), raw: s };
  }

  const between = /^([1-5])[-/]([2-6])$/.exec(s);
  if (between) {
    const a = Number(between[1]);
    const b = Number(between[2]);
    if (b !== a + 1) return { ok: false, error: 'Zwischennoten nur für benachbarte Noten, z. B. 2-3.' };
    if (!opts.allowDecimals) return { ok: false, error: 'Zwischennoten sind deaktiviert (Einstellungen → Noten).' };
    return { ok: true, value: a + 0.5, raw: `${a}-${b}` };
  }

  const dec = /^(\d)(?:[.,](\d{1,2}))$/.exec(s);
  if (dec) {
    if (!opts.allowDecimals) return { ok: false, error: 'Dezimalnoten sind deaktiviert (Einstellungen → Noten).' };
    const value = Number(`${dec[1]}.${dec[2]}`);
    if (value < GRADE_MIN || value > GRADE_MAX) return { ok: false, error: 'Die Note muss zwischen 1,0 und 6,0 liegen.' };
    return { ok: true, value, raw: formatNumber(value, dec[2].length) };
  }

  if (/^\d+([.,]\d+)?$/.test(s)) {
    const v = Number(s.replace(',', '.'));
    if (v < GRADE_MIN || v > GRADE_MAX) return { ok: false, error: 'Die Note muss zwischen 1 und 6 liegen.' };
    return { ok: false, error: 'Höchstens zwei Nachkommastellen, z. B. 2,25.' };
  }

  return {
    ok: false,
    error: opts.plusMinus.enabled
      ? 'Ungültige Note. Beispiele: 2, 2+, 3-, 2,5'
      : 'Ungültige Note. Erlaubt sind 1 bis 6' + (opts.allowDecimals ? ', z. B. 2 oder 2,5.' : '.'),
  };
}

/** Kaufmännisches Runden ohne Gleitkomma-Artefakte (1,005 → 1,01). */
export function roundHalfUp(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return value;
  const sign = value < 0 ? -1 : 1;
  const shifted = Number(`${Math.abs(value)}e${decimals}`);
  return (sign * Number(`${Math.round(shifted)}e-${decimals}`)) || 0;
}

function roundTo(value: number, decimals: number): number {
  return roundHalfUp(value, decimals);
}

const numberFormatters = new Map<number, Intl.NumberFormat>();
export function formatNumber(value: number, decimals = 2): string {
  let f = numberFormatters.get(decimals);
  if (!f) {
    f = new Intl.NumberFormat('de-DE', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    numberFormatters.set(decimals, f);
  }
  return f.format(roundHalfUp(value, decimals));
}

/** Durchschnitt für die Anzeige: standardmäßig zwei Nachkommastellen, „–“ wenn keine Noten. */
export function formatAverage(value: number | null | undefined, decimals = 2): string {
  if (value == null || !Number.isFinite(value)) return '–';
  return formatNumber(value, decimals);
}

/** Notenwert als kompakte Zahl ("2", "2,25"). */
export function formatGradeValue(value: number): string {
  if (Number.isInteger(value)) return String(value);
  const r = roundHalfUp(value, 2);
  return formatNumber(r, Number.isInteger(r * 10) ? 1 : 2);
}

export type GradeTone = 'excellent' | 'good' | 'ok' | 'weak' | 'poor';
export function gradeTone(value: number | null | undefined): GradeTone | null {
  if (value == null) return null;
  if (value < 1.5) return 'excellent';
  if (value < 2.5) return 'good';
  if (value < 3.5) return 'ok';
  if (value < 4.5) return 'weak';
  return 'poor';
}

export const GRADE_WORDS: Record<number, string> = {
  1: 'sehr gut',
  2: 'gut',
  3: 'befriedigend',
  4: 'ausreichend',
  5: 'mangelhaft',
  6: 'ungenügend',
};

export function validateWeight(weight: unknown): string | null {
  if (weight == null || weight === '') return null;
  const w = Number(weight);
  if (!Number.isFinite(w)) return 'Die Gewichtung muss eine Zahl sein.';
  if (w < 0) return 'Die Gewichtung darf nicht negativ sein.';
  if (w > 100) return 'Die Gewichtung ist ungewöhnlich hoch (max. 100).';
  return null;
}

export function validatePoints(points: number | null | undefined, maxPoints: number | null | undefined): string | null {
  const hasP = points != null && !Number.isNaN(points);
  const hasM = maxPoints != null && !Number.isNaN(maxPoints);
  if (!hasP && !hasM) return null;
  if (hasP && (points as number) < 0) return 'Erreichte Punkte dürfen nicht negativ sein.';
  if (hasM && (maxPoints as number) <= 0) return 'Die maximale Punktzahl muss größer als 0 sein.';
  if (hasP && hasM && (points as number) > (maxPoints as number)) return 'Erreichte Punkte dürfen die maximale Punktzahl nicht übersteigen.';
  return null;
}

export function percentOf(points?: number | null, maxPoints?: number | null): number | null {
  if (points == null || maxPoints == null || !(maxPoints > 0)) return null;
  return (points / maxPoints) * 100;
}

// ---------------------------------------------------------------------------
// Gewichtung & Durchschnitte (intern immer ungerundet)
// ---------------------------------------------------------------------------

export function effectiveWeight(grade: Grade, subject: Subject | undefined, typeWeights: Record<AssessmentType, number>): number {
  if (grade.weight != null && Number.isFinite(grade.weight)) return grade.weight;
  const sw = subject?.typeWeights?.[grade.type];
  if (sw != null && Number.isFinite(sw)) return sw;
  const tw = typeWeights[grade.type];
  return tw != null && Number.isFinite(tw) ? tw : 1;
}

export interface WeightedItem {
  value: number;
  weight: number;
}

/** Gewichteter Durchschnitt = Σ(Note × Gewichtung) / Σ Gewichtungen. Gewichtung 0 zählt nicht. */
export function weightedMean(items: WeightedItem[]): number | null {
  let sum = 0;
  let weights = 0;
  for (const { value, weight } of items) {
    if (!(weight > 0) || !Number.isFinite(value)) continue;
    sum += value * weight;
    weights += weight;
  }
  return weights > 0 ? sum / weights : null;
}

export function arithmeticMean(values: number[]): number | null {
  const v = values.filter((x) => Number.isFinite(x));
  if (!v.length) return null;
  return v.reduce((a, b) => a + b, 0) / v.length;
}

export interface SumContext {
  /** Σ Note × Gewicht */
  S: number;
  /** Σ Gewichte */
  W: number;
}

export function sumContext(items: WeightedItem[]): SumContext {
  let S = 0;
  let W = 0;
  for (const { value, weight } of items) {
    if (!(weight > 0)) continue;
    S += value * weight;
    W += weight;
  }
  return { S, W };
}

export function contextAverage(ctx: SumContext): number | null {
  return ctx.W > 0 ? ctx.S / ctx.W : null;
}

/** Zählt dieses Fach für den Gesamtdurchschnitt? (belegt, benotet, nicht archiviert) */
export function isCountedSubject(s: Subject): boolean {
  return s.graded && s.enrolled && !s.archived;
}

export interface SubjectStat {
  subject: Subject;
  grades: Grade[];
  /** gewichteter Fachdurchschnitt, null = keine (gewichteten) Noten */
  average: number | null;
  /** ungewichteter Durchschnitt */
  plainAverage: number | null;
  count: number;
  weightSum: number;
  best: number | null;
  worst: number | null;
  /** Veränderung durch die letzte Note: negativ = verbessert */
  lastChange: number | null;
  counted: boolean;
}

export function sortGradesByDate(grades: Grade[]): Grade[] {
  return [...grades].sort((a, b) => (a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date)));
}

export function gradeItems(grades: Grade[], subject: Subject | undefined, settings: GradingSettings): WeightedItem[] {
  return grades.map((g) => ({ value: g.value, weight: effectiveWeight(g, subject, settings.typeWeights) }));
}

export function computeSubjectStats(subjects: Subject[], grades: Grade[], settings: GradingSettings): SubjectStat[] {
  const bySubject = new Map<ID, Grade[]>();
  for (const g of grades) {
    const list = bySubject.get(g.subjectId);
    if (list) list.push(g);
    else bySubject.set(g.subjectId, [g]);
  }
  return subjects.map((subject) => {
    const list = sortGradesByDate(bySubject.get(subject.id) ?? []);
    const items = gradeItems(list, subject, settings);
    const average = weightedMean(items);
    let lastChange: number | null = null;
    if (list.length >= 2 && average != null) {
      const prev = weightedMean(items.slice(0, -1));
      if (prev != null) lastChange = average - prev;
    }
    const values = list.map((g) => g.value);
    return {
      subject,
      grades: list,
      average,
      plainAverage: arithmeticMean(values),
      count: list.length,
      weightSum: items.reduce((a, i) => a + (i.weight > 0 ? i.weight : 0), 0),
      best: values.length ? Math.min(...values) : null,
      worst: values.length ? Math.max(...values) : null,
      lastChange,
      counted: isCountedSubject(subject),
    };
  });
}

/**
 * Gesamtdurchschnitt.
 * subjects (Standard): Mittel der Fachdurchschnitte aller belegten, benoteten Fächer mit Noten (Fächer ohne Noten zählen nicht als 0).
 * grades: gewichteter Durchschnitt über alle Einzelnoten dieser Fächer.
 */
export function overallAverage(stats: SubjectStat[], settings: GradingSettings, mode: GradingSettings['overallMode'] = settings.overallMode): number | null {
  const counted = stats.filter((s) => s.counted);
  if (mode === 'grades') {
    const items: WeightedItem[] = [];
    for (const s of counted) items.push(...gradeItems(s.grades, s.subject, settings));
    return weightedMean(items);
  }
  return weightedMean(
    counted.filter((s) => s.average != null).map((s) => ({ value: s.average as number, weight: s.subject.weight > 0 ? s.subject.weight : 0 })),
  );
}

/** Ungewichteter Durchschnitt aller Einzelnoten (zählende Fächer). */
export function plainOverall(stats: SubjectStat[]): number | null {
  return arithmeticMean(stats.filter((s) => s.counted).flatMap((s) => s.grades.map((g) => g.value)));
}

export function countedGrades(stats: SubjectStat[]): Grade[] {
  return stats.filter((s) => s.counted).flatMap((s) => s.grades);
}

/** Durchschnitt bestimmter Leistungsarten (gewichtet) über zählende Fächer. */
export function averageForTypes(stats: SubjectStat[], types: AssessmentType[], settings: GradingSettings): number | null {
  const items: WeightedItem[] = [];
  for (const s of stats) {
    if (!s.counted) continue;
    items.push(...gradeItems(s.grades.filter((g) => types.includes(g.type)), s.subject, settings));
  }
  return weightedMean(items);
}

export function bestAndWorst(grades: Grade[]): { best: Grade | null; worst: Grade | null } {
  let best: Grade | null = null;
  let worst: Grade | null = null;
  for (const g of grades) {
    if (!best || g.value < best.value || (g.value === best.value && g.date > best.date)) best = g;
    if (!worst || g.value > worst.value || (g.value === worst.value && g.date > worst.date)) worst = g;
  }
  return { best, worst };
}

/** Bestes und schwächstes Fach (nur zählende Fächer mit Noten). */
export function bestAndWeakestSubject(stats: SubjectStat[]): { best: SubjectStat | null; weakest: SubjectStat | null } {
  const rated = stats.filter((s) => s.counted && s.average != null);
  if (!rated.length) return { best: null, weakest: null };
  const sorted = [...rated].sort((a, b) => (a.average as number) - (b.average as number));
  return { best: sorted[0], weakest: sorted.length > 1 ? sorted[sorted.length - 1] : null };
}

export function gradeDistribution(grades: Grade[]): { grade: number; count: number }[] {
  const counts = [0, 0, 0, 0, 0, 0];
  for (const g of grades) {
    const bucket = Math.min(6, Math.max(1, Math.round(g.value)));
    counts[bucket - 1] += 1;
  }
  return counts.map((count, i) => ({ grade: i + 1, count }));
}

// ---------------------------------------------------------------------------
// Halbjahre & Schuljahr
// ---------------------------------------------------------------------------

export function termForDate(terms: Term[], date: ISODate): Term | null {
  return terms.find((t) => date >= t.start && date <= t.end) ?? null;
}

/** Halbjahr für ein Datum; liegt es außerhalb, das zeitlich nächste Halbjahr. */
export function nearestTerm(terms: Term[], date: ISODate): Term | null {
  if (!terms.length) return null;
  const exact = termForDate(terms, date);
  if (exact) return exact;
  const sorted = [...terms].sort((a, b) => a.start.localeCompare(b.start));
  const before = sorted.filter((t) => t.end < date);
  if (before.length) return before[before.length - 1];
  return sorted[0];
}

export function termLabel(t: Term | null | undefined, short = false): string {
  if (!t) return 'Ohne Halbjahr';
  return short ? `${t.half}. HJ ${t.schoolYear}` : `${t.half}. Halbjahr ${t.schoolYear}`;
}

export function termsOfYear(terms: Term[], schoolYear: string): Term[] {
  return terms.filter((t) => t.schoolYear === schoolYear).sort((a, b) => a.half - b.half);
}

export function schoolYears(terms: Term[]): string[] {
  return [...new Set(terms.map((t) => t.schoolYear))].sort();
}

export function validateTerms(terms: Term[]): string[] {
  const errors: string[] = [];
  const sorted = [...terms].sort((a, b) => a.start.localeCompare(b.start));
  for (const t of sorted) {
    if (!t.start || !t.end) errors.push(`${termLabel(t)}: Start und Ende angeben.`);
    else if (t.end < t.start) errors.push(`${termLabel(t)}: Das Ende liegt vor dem Beginn.`);
  }
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].start <= sorted[i - 1].end) errors.push(`${termLabel(sorted[i - 1])} und ${termLabel(sorted[i])} überschneiden sich.`);
  }
  const ids = new Set<string>();
  for (const t of terms) {
    const key = `${t.schoolYear}-${t.half}`;
    if (ids.has(key)) errors.push(`${termLabel(t)} ist doppelt vorhanden.`);
    ids.add(key);
  }
  return errors;
}

/** Fachdurchschnitt im Schuljahr nach konfigurierter Berechnung. */
export function yearSubjectAverage(subject: Subject, grades: Grade[], yearTerms: Term[], settings: GradingSettings): number | null {
  const termIds = new Set(yearTerms.map((t) => t.id));
  const yearGrades = grades.filter((g) => g.subjectId === subject.id && termIds.has(g.termId));
  if (settings.yearMode === 'combined') return weightedMean(gradeItems(yearGrades, subject, settings));
  const parts: WeightedItem[] = [];
  yearTerms.forEach((t, i) => {
    const avg = weightedMean(gradeItems(yearGrades.filter((g) => g.termId === t.id), subject, settings));
    const w = settings.yearTermWeights[i] ?? 1;
    if (avg != null) parts.push({ value: avg, weight: w });
  });
  return weightedMean(parts);
}

/** Jahresdurchschnitt gesamt. */
export function yearOverallAverage(subjects: Subject[], grades: Grade[], yearTerms: Term[], settings: GradingSettings): number | null {
  const counted = subjects.filter(isCountedSubject);
  if (settings.overallMode === 'grades') {
    const termIds = new Set(yearTerms.map((t) => t.id));
    const pool = (filter: (g: Grade) => boolean) => {
      const items: WeightedItem[] = [];
      for (const s of counted) items.push(...gradeItems(grades.filter((g) => g.subjectId === s.id && filter(g)), s, settings));
      return weightedMean(items);
    };
    if (settings.yearMode === 'combined') return pool((g) => termIds.has(g.termId));
    const parts: WeightedItem[] = [];
    yearTerms.forEach((t, i) => {
      const avg = pool((g) => g.termId === t.id);
      if (avg != null) parts.push({ value: avg, weight: settings.yearTermWeights[i] ?? 1 });
    });
    return weightedMean(parts);
  }
  const items: WeightedItem[] = [];
  for (const s of counted) {
    const avg = yearSubjectAverage(s, grades, yearTerms, settings);
    if (avg != null) items.push({ value: avg, weight: s.weight });
  }
  return weightedMean(items);
}

// ---------------------------------------------------------------------------
// Notensimulator
// ---------------------------------------------------------------------------

export type RequiredStatus = 'achievable' | 'always' | 'impossible';

export interface RequiredResult {
  status: RequiredStatus;
  /** Rechnerisch notwendige Note (≤ dieser Wert erreicht das Ziel) */
  required: number;
  /** Bestmöglicher Durchschnitt mit einer 1 */
  bestPossible: number;
  /** Ergebnis mit einer 6 */
  worstPossible: number;
  currentMeets: boolean;
}

/**
 * Welche Note x (mit Gewicht w) wird benötigt, damit (S + x·w) / (W + w) ≤ Ziel?
 * x = (Ziel·(W + w) − S) / w
 */
export function requiredGradeForTarget(ctx: SumContext, target: number, weight: number): RequiredResult {
  const w = weight > 0 ? weight : 1;
  const x = (target * (ctx.W + w) - ctx.S) / w;
  const bestPossible = (ctx.S + GRADE_MIN * w) / (ctx.W + w);
  const worstPossible = (ctx.S + GRADE_MAX * w) / (ctx.W + w);
  const current = contextAverage(ctx);
  const currentMeets = current != null && current <= target + EPS;
  let status: RequiredStatus = 'achievable';
  if (x < GRADE_MIN - EPS) status = 'impossible';
  else if (x >= GRADE_MAX - EPS) status = 'always';
  return { status, required: x, bestPossible, worstPossible, currentMeets };
}

/** Schlechteste erlaubte Note, die das Ziel noch erreicht (z. B. 2,6 → „2“ bzw. „3+“). */
export function worstSufficientGrade(required: number, opts: ParseOptions): { value: number; label: string } | null {
  const candidates: { value: number; label: string }[] = [];
  for (let base = 1; base <= 6; base++) {
    candidates.push({ value: base, label: String(base) });
    if (opts.plusMinus.enabled) {
      if (base > 1) candidates.push({ value: base - opts.plusMinus.plus, label: `${base}+` });
      if (base < 6) candidates.push({ value: base + opts.plusMinus.minus, label: `${base}-` });
    }
  }
  const ok = candidates.filter((c) => c.value <= required + EPS).sort((a, b) => b.value - a.value);
  return ok[0] ?? null;
}

/** Abrunden auf zwei Stellen für „… oder besser“-Angaben (damit der angezeigte Wert sicher reicht). */
export function floor2(value: number): number {
  return Math.floor(roundHalfUp(value, 6) * 100) / 100;
}

export function addToContext(ctx: SumContext, additions: WeightedItem[]): SumContext {
  const extra = sumContext(additions);
  return { S: ctx.S + extra.S, W: ctx.W + extra.W };
}

/** Wie viele Noten mit dem Wert `value` sind nötig, um das Ziel zu erreichen? null = mit diesem Wert unmöglich. */
export function countNeeded(ctx: SumContext, target: number, value: number, weight: number, max = 500): number | null {
  const current = contextAverage(ctx);
  if (current != null && current <= target + EPS) return 0;
  if (ctx.W === 0) return value <= target + EPS ? 1 : null;
  if (value >= target - EPS) return null;
  const w = weight > 0 ? weight : 1;
  let n = Math.ceil((ctx.S - target * ctx.W) / (w * (target - value)) - EPS);
  n = Math.max(1, n);
  // numerische Absicherung
  while (n > 1 && (ctx.S + (n - 1) * value * w) / (ctx.W + (n - 1) * w) <= target + EPS) n -= 1;
  while ((ctx.S + n * value * w) / (ctx.W + n * w) > target + EPS) n += 1;
  return n > max ? null : n;
}

export interface OverallContext {
  /** Σ Fachdurchschnitt × Fachgewicht der übrigen Fächer */
  othersSum: number;
  othersWeight: number;
  subjectWeight: number;
  subjectCtx: SumContext;
}

/** Benötigter Fachdurchschnitt, damit der Gesamtdurchschnitt (Modus „Fächer“) das Ziel erreicht. */
export function requiredSubjectAverage(oc: OverallContext, target: number): number {
  const total = oc.othersWeight + oc.subjectWeight;
  return (target * total - oc.othersSum) / oc.subjectWeight;
}

export function buildOverallContext(stats: SubjectStat[], subjectId: ID, settings: GradingSettings): OverallContext | null {
  const target = stats.find((s) => s.subject.id === subjectId);
  if (!target || !target.counted) return null;
  let othersSum = 0;
  let othersWeight = 0;
  for (const s of stats) {
    if (!s.counted || s.subject.id === subjectId || s.average == null || !(s.subject.weight > 0)) continue;
    othersSum += s.average * s.subject.weight;
    othersWeight += s.subject.weight;
  }
  return {
    othersSum,
    othersWeight,
    subjectWeight: target.subject.weight > 0 ? target.subject.weight : 1,
    subjectCtx: sumContext(gradeItems(target.grades, target.subject, settings)),
  };
}

/** Benötigte Note für ein Ziel beim Gesamtdurchschnitt. */
export function requiredGradeForOverall(
  stats: SubjectStat[],
  subjectId: ID,
  target: number,
  weight: number,
  settings: GradingSettings,
): RequiredResult | null {
  const subjectStat = stats.find((s) => s.subject.id === subjectId);
  if (!subjectStat || !subjectStat.counted) return null;
  if (settings.overallMode === 'grades') {
    const items: WeightedItem[] = [];
    for (const s of stats) if (s.counted) items.push(...gradeItems(s.grades, s.subject, settings));
    return requiredGradeForTarget(sumContext(items), target, weight);
  }
  const oc = buildOverallContext(stats, subjectId, settings);
  if (!oc) return null;
  const needAvg = requiredSubjectAverage(oc, target);
  const inner = requiredGradeForTarget(oc.subjectCtx, needAvg, weight);
  const total = oc.othersWeight + oc.subjectWeight;
  const overallWith = (avg: number) => (oc.othersSum + avg * oc.subjectWeight) / total;
  const w = weight > 0 ? weight : 1;
  const best = overallWith((oc.subjectCtx.S + GRADE_MIN * w) / (oc.subjectCtx.W + w));
  const worst = overallWith((oc.subjectCtx.S + GRADE_MAX * w) / (oc.subjectCtx.W + w));
  const current = overallAverage(stats, settings, 'subjects');
  return {
    status: inner.status,
    required: inner.required,
    bestPossible: best,
    worstPossible: worst,
    currentMeets: current != null && current <= target + EPS,
  };
}

/** Simuliert zusätzliche (hypothetische) Noten – nichts wird gespeichert. */
export function simulateStats(
  subjects: Subject[],
  grades: Grade[],
  settings: GradingSettings,
  additions: { subjectId: ID; value: number; type: AssessmentType; weight?: number | null }[],
): SubjectStat[] {
  const fake: Grade[] = additions.map((a, i) => ({
    id: `sim-${i}`,
    subjectId: a.subjectId,
    value: a.value,
    raw: String(a.value),
    date: '9999-12-31',
    title: 'Simulation',
    type: a.type,
    weight: a.weight ?? null,
    termId: 'sim',
    createdAt: `9999-12-31T00:00:${String(i).padStart(2, '0')}Z`,
    updatedAt: '',
  }));
  return computeSubjectStats(subjects, [...grades, ...fake], settings);
}

export interface InfluenceRow {
  subject: Subject;
  average: number | null;
  count: number;
  /** Veränderung des Gesamtdurchschnitts durch eine zusätzliche 1 (negativ = besser) */
  deltaWithOne: number;
  /** Veränderung durch eine zusätzliche 4 */
  deltaWithFour: number;
  /** Anteil an der Abweichung vom Gesamtschnitt: positiv = zieht nach unten */
  pull: number;
}

/** Welche Fächer haben den größten Einfluss auf den Gesamtdurchschnitt? */
export function subjectInfluence(subjects: Subject[], grades: Grade[], settings: GradingSettings, type: AssessmentType = 'test'): InfluenceRow[] {
  const stats = computeSubjectStats(subjects, grades, settings);
  const base = overallAverage(stats, settings);
  const counted = stats.filter((s) => s.counted);
  const totalWeight = counted.filter((s) => s.average != null).reduce((a, s) => a + s.subject.weight, 0);
  return counted
    .map((s) => {
      const with1 = overallAverage(simulateStats(subjects, grades, settings, [{ subjectId: s.subject.id, value: 1, type }]), settings);
      const with4 = overallAverage(simulateStats(subjects, grades, settings, [{ subjectId: s.subject.id, value: 4, type }]), settings);
      const pull = base != null && s.average != null && totalWeight > 0 ? ((s.average - base) * s.subject.weight) / totalWeight : 0;
      return {
        subject: s.subject,
        average: s.average,
        count: s.count,
        deltaWithOne: base != null && with1 != null ? with1 - base : 0,
        deltaWithFour: base != null && with4 != null ? with4 - base : 0,
        pull,
      };
    })
    .sort((a, b) => a.deltaWithOne - b.deltaWithOne);
}

/** Verlauf: laufender Durchschnitt nach jeder Note (chronologisch). */
export function runningAverage(grades: Grade[], subjects: Subject[], settings: GradingSettings): { date: ISODate; grade: Grade; average: number }[] {
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const sorted = sortGradesByDate(grades);
  const out: { date: ISODate; grade: Grade; average: number }[] = [];
  const perSubject = new Map<ID, WeightedItem[]>();
  for (const g of sorted) {
    const subject = subjectMap.get(g.subjectId);
    if (!subject || !isCountedSubject(subject)) continue;
    const list = perSubject.get(g.subjectId) ?? [];
    list.push({ value: g.value, weight: effectiveWeight(g, subject, settings.typeWeights) });
    perSubject.set(g.subjectId, list);
    let avg: number | null;
    if (settings.overallMode === 'grades') {
      avg = weightedMean([...perSubject.values()].flat());
    } else {
      const items: WeightedItem[] = [];
      for (const [sid, list2] of perSubject) {
        const a = weightedMean(list2);
        const s = subjectMap.get(sid);
        if (a != null && s) items.push({ value: a, weight: s.weight });
      }
      avg = weightedMean(items);
    }
    if (avg != null) out.push({ date: g.date, grade: g, average: avg });
  }
  return out;
}

/** Längste aktuelle Serie guter Noten (chronologisch rückwärts). */
export function currentGoodStreak(grades: Grade[], threshold: number): number {
  const sorted = sortGradesByDate(grades);
  let n = 0;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].value < threshold - EPS) n++;
    else break;
  }
  return n;
}

export function bestGoodStreak(grades: Grade[], threshold: number): number {
  let best = 0;
  let cur = 0;
  for (const g of sortGradesByDate(grades)) {
    if (g.value < threshold - EPS) {
      cur++;
      best = Math.max(best, cur);
    } else cur = 0;
  }
  return best;
}
