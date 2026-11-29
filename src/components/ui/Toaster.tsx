import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { useToasts, type ToastTone } from '../../data/toasts';
import { cn } from '../../lib/cn';

const ICON: Record<ToastTone, typeof Info> = { success: CircleCheck, error: CircleAlert, info: Info, warning: TriangleAlert };
const COLOR: Record<ToastTone, string> = { success: 'text-good', error: 'text-bad', info: 'text-accent', warning: 'text-warn' };

export function Toaster() {
  const items = useToasts((s) => s.items);
  const dismiss = useToasts((s) => s.dismiss);
  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-[70] flex flex-col items-center gap-2 px-3 md:bottom-6 md:items-end md:px-6"
    >
      {items.map((t) => {
        const I = ICON[t.tone];
        return (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex w-full max-w-sm animate-toast items-start gap-3 rounded-2xl border border-line bg-surface px-4 py-3 shadow-[var(--shadow-pop)]"
          >
            <I className={cn('mt-0.5 size-[18px] shrink-0', COLOR[t.tone])} strokeWidth={2} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold text-ink">{t.title}</p>
              {t.description && <p className="mt-0.5 text-[13px] text-ink-3">{t.description}</p>}
            </div>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  t.action?.onClick();
                  dismiss(t.id);
                }}
                className="shrink-0 rounded-lg px-2 py-1 text-[13px] font-semibold text-accent hover:bg-accent-soft"
              >
                {t.action.label}
              </button>
            )}
            <button type="button" onClick={() => dismiss(t.id)} className="-mr-1 shrink-0 rounded-lg p-1 text-ink-3 hover:bg-sunken hover:text-ink" aria-label="Meldung schließen">
              <X className="size-4" aria-hidden />
            </button>
          </div>
        );
      })}
    </div>
  );
}
