import { useEffect, useState } from 'react';
import { GRADE_WORDS, parseGradeInput, type ParseOptions } from '../../domain/grades';
import { cn } from '../../lib/cn';
import { Input } from '../ui/primitives';
import { toneColor } from '../ui/bits';

function split(raw: string): { base: number | null; mod: '' | '+' | '-'; custom: string | null } {
  const m = /^([1-6])([+-]?)$/.exec(raw.trim());
  if (m) return { base: Number(m[1]), mod: m[2] as '' | '+' | '-', custom: null };
  return { base: null, mod: '', custom: raw.trim() ? raw : null };
}

/** Notenauswahl 1–6 mit optionalem Plus/Minus und freier Eingabe (z. B. 2,5). */
export function GradePicker({ value, onChange, options, error, id }: { value: string; onChange: (raw: string) => void; options: ParseOptions; error?: string | null; id?: string }) {
  const initial = split(value);
  const [custom, setCustom] = useState(initial.custom != null);
  const [customText, setCustomText] = useState(initial.custom ?? '');
  const { base, mod } = split(value);

  useEffect(() => {
    if (!custom) return;
    onChange(customText);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customText, custom]);

  const setBase = (b: number) => {
    setCustom(false);
    let m = mod;
    if ((b === 1 && m === '+') || (b === 6 && m === '-')) m = '';
    onChange(`${b}${m}`);
  };
  const setMod = (m: '' | '+' | '-') => {
    if (base == null) return;
    if ((base === 1 && m === '+') || (base === 6 && m === '-')) return;
    onChange(`${base}${m}`);
  };
  const parsed = value ? parseGradeInput(value, options) : null;

  return (
    <div className="space-y-2" id={id}>
      <div role="radiogroup" aria-label="Note" className="grid grid-cols-6 gap-1.5">
        {[1, 2, 3, 4, 5, 6].map((n) => {
          const active = !custom && base === n;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setBase(n)}
              className={cn(
                'flex h-14 flex-col items-center justify-center rounded-xl border text-ink transition-[background-color,border-color,transform] active:scale-95',
                active ? 'border-transparent' : 'border-line bg-surface hover:border-line-strong',
              )}
              style={active ? { background: `color-mix(in oklab, ${toneColor(n)} 22%, transparent)`, boxShadow: `inset 0 0 0 2px ${toneColor(n)}` } : undefined}
            >
              <span className="text-[19px] font-bold leading-none tnum">{n}</span>
              <span className="mt-1 hidden text-[10.5px] text-ink-3 sm:block">{GRADE_WORDS[n]}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {options.plusMinus.enabled && (
          <div role="radiogroup" aria-label="Tendenz" className="inline-flex rounded-xl bg-sunken p-0.5">
            {(
              [
                ['+', 'Plus'],
                ['', 'Glatt'],
                ['-', 'Minus'],
              ] as const
            ).map(([m, label]) => {
              const disabled = custom || base == null || (base === 1 && m === '+') || (base === 6 && m === '-');
              const active = !custom && base != null && mod === m;
              return (
                <button
                  key={label}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={disabled}
                  onClick={() => setMod(m)}
                  className={cn('h-8 min-w-14 rounded-[10px] px-3 text-[13px] font-semibold transition-colors disabled:opacity-35', active ? 'bg-surface text-ink shadow-sm' : 'text-ink-3 hover:text-ink')}
                >
                  {m === '' ? label : `${m === '+' ? '+' : '−'} ${label}`}
                </button>
              );
            })}
          </div>
        )}
        {options.allowDecimals && (
          <button
            type="button"
            onClick={() => {
              setCustom((c) => !c);
              if (custom) onChange(base ? `${base}${mod}` : '');
            }}
            className={cn('h-8 rounded-[10px] px-3 text-[13px] font-semibold transition-colors', custom ? 'bg-accent-soft text-accent' : 'text-ink-3 hover:bg-sunken hover:text-ink')}
          >
            Andere Note (z. B. 2,5)
          </button>
        )}
        {parsed?.ok && <span className="ml-auto text-[12.5px] text-ink-3 tnum">Notenwert {String(parsed.value).replace('.', ',')}</span>}
      </div>
      {custom && <Input aria-label="Note frei eingeben" placeholder="z. B. 2,5 oder 2-3" value={customText} onChange={(e) => setCustomText(e.target.value)} inputMode="decimal" aria-invalid={!!error} />}
      {error && (
        <p className="text-[12.5px] font-medium text-bad" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
