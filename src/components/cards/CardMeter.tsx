import { MEASURE_LEVELS, MEASURES } from '../../domain/constants';
import { cn } from '../../lib/cn';

const SHORT: Record<number, string> = { 3: 'Dienst', 5: 'Elterngespräch', 8: 'Missbilligung', 10: 'Verweis' };

/**
 * Fortschrittsanzeige 0–10 als Reihe echter Kartenformen.
 * Maßnahmenstufen 3, 5, 8 und 10 sind markiert; Farbe ist nie das einzige Merkmal (Zahlen & Beschriftung).
 */
export function CardMeter({ active, size = 'md', showLabels = true, className }: { active: number; size?: 'sm' | 'md' | 'lg'; showLabels?: boolean; className?: string }) {
  const filled = Math.min(10, Math.max(0, active));
  const extra = Math.max(0, active - 10);
  const cardH = size === 'sm' ? 'h-7' : size === 'lg' ? 'h-16 sm:h-20' : 'h-10';
  return (
    <div className={cn('w-full', className)} role="img" aria-label={`${active} von 10 gelben Karten aktiv. Maßnahmenstufen bei 3, 5, 8 und 10 Karten.`}>
      <div className="flex items-end gap-1 sm:gap-1.5">
        {Array.from({ length: 10 }, (_, i) => {
          const n = i + 1;
          const on = n <= filled;
          const level = (MEASURE_LEVELS as number[]).includes(n);
          return (
            <div key={n} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <div
                className={cn(
                  'relative w-full max-w-12 rounded-[5px] transition-[background-color,box-shadow,transform] duration-300',
                  cardH,
                  on ? 'bg-yellow-card shadow-[0_1px_0_rgb(0_0_0/0.08)]' : 'bg-sunken',
                  level && !on && 'shadow-[inset_0_0_0_1.5px_var(--c-line-strong)]',
                  on && n === filled && size === 'lg' && '-translate-y-0.5',
                )}
              >
                {level && size !== 'sm' && <span className={cn('absolute inset-x-0 bottom-1 text-center text-[10px] font-bold tnum', on ? 'text-yellow-ink' : 'text-ink-3')}>{n}</span>}
              </div>
            </div>
          );
        })}
        {extra > 0 && <span className="ml-1 shrink-0 self-center text-[13px] font-semibold text-ink-2 tnum">+{extra}</span>}
      </div>
      {showLabels && size !== 'sm' && (
        <div className="relative mt-2 h-8 text-[11px] text-ink-3">
          {MEASURE_LEVELS.map((l) => (
            <span
              key={l}
              className={cn('absolute whitespace-nowrap leading-tight', l === 10 ? 'text-right' : '-translate-x-1/2 text-center', filled >= l && 'font-semibold text-ink-2')}
              style={l === 10 ? { right: 0 } : { left: `${((l - 0.5) / 10) * 100}%` }}
              title={MEASURES[l].text}
            >
              <span className="block">Stufe {l}</span>
              <span className="hidden sm:block">{SHORT[l]}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
