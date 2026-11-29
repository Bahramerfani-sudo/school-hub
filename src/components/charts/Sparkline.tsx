import { cn } from '../../lib/cn';

/** Kleine Verlaufslinie ohne Achsen (Dashboard). Kleinere Werte werden höher gezeichnet (Noten). */
export function Sparkline({ values, invert = true, className, label }: { values: number[]; invert?: boolean; className?: string; label?: string }) {
  if (values.length < 2) return null;
  const w = 120;
  const h = 36;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * (w - 4) + 2;
    const n = (v - min) / span;
    const y = invert ? 4 + n * (h - 8) : h - 4 - n * (h - 8);
    return [x, y];
  });
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn('h-9 w-[120px]', className)} role="img" aria-label={label ?? 'Verlauf'}>
      <path d={d} fill="none" stroke="var(--c-accent)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r={4} fill="var(--c-accent)" stroke="var(--c-surface)" strokeWidth={2} />
    </svg>
  );
}
