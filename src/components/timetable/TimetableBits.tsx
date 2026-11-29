import { DoorOpen, UserRound } from 'lucide-react';
import { GROUP_CATEGORY_LABEL } from '../../domain/constants';
import { minutesOf, zonedParts } from '../../domain/dates';
import { hasTime, type Slot, type SlotEntry } from '../../domain/timetable';
import type { Subject } from '../../domain/types';
import { cn } from '../../lib/cn';

export function Meta({ teacher, room, className, roomChanged }: { teacher?: string; room?: string; className?: string; roomChanged?: boolean }) {
  return (
    <span className={cn('inline-flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px] text-ink-3', className)}>
      {teacher && (
        <span className="inline-flex items-center gap-1" title="Lehrkraft">
          <UserRound className="size-3.5 shrink-0" aria-hidden />
          <span className="sr-only">Lehrkraft</span>
          {teacher}
        </span>
      )}
      {room && (
        <span className={cn('inline-flex items-center gap-1', roomChanged && 'font-semibold text-warn')} title={roomChanged ? 'Raumänderung' : 'Raum'}>
          <DoorOpen className="size-3.5 shrink-0" aria-hidden />
          <span className="sr-only">{roomChanged ? 'Neuer Raum' : 'Raum'}</span>
          {room}
        </span>
      )}
    </span>
  );
}

export function entryLabel(slot: Slot): string {
  if (slot.attended) return slot.attended.title;
  if (slot.unresolvedGroup) return GROUP_CATEGORY_LABEL[slot.unresolvedGroup];
  return '';
}

export function slotColor(slot: Slot, subjects: Map<string, Subject>): string {
  const sid = slot.attended?.subjectId;
  if (sid && subjects.get(sid)) return subjects.get(sid)!.color;
  return 'var(--c-ink-3)';
}

/**
 * Tagesband: der Schultag als Streifen – Blöcke in Fachfarbe, Pausen als Lücken, „jetzt“ als Markierung.
 */
export function DayRibbon({ slots, subjects, now, isToday, className }: { slots: Slot[]; subjects: Map<string, Subject>; now: number; isToday: boolean; className?: string }) {
  const timed = slots.filter((s) => hasTime(s.period));
  const counting = timed.filter((s) => s.counts);
  if (!counting.length) return null;
  const start = minutesOf(counting[0].period.start as string);
  const end = minutesOf(counting[counting.length - 1].period.end as string);
  const span = Math.max(1, end - start);
  const nowMin = zonedParts(now).minutes;
  const nowPct = ((nowMin - start) / span) * 100;
  return (
    <div className={cn('w-full', className)}>
      <div className="relative h-9" role="img" aria-label={`Schultag von ${counting[0].period.start} bis ${counting[counting.length - 1].period.end} Uhr`}>
        <div className="absolute inset-y-[13px] left-0 right-0 rounded-full bg-sunken" aria-hidden />
        {counting.map((s) => {
          const a = ((minutesOf(s.period.start as string) - start) / span) * 100;
          const b = ((minutesOf(s.period.end as string) - start) / span) * 100;
          const past = isToday && nowMin >= minutesOf(s.period.end as string);
          const current = isToday && nowMin >= minutesOf(s.period.start as string) && nowMin < minutesOf(s.period.end as string);
          return (
            <div
              key={s.period.id}
              className={cn('absolute top-[9px] h-[18px] rounded-md transition-opacity', past && 'opacity-35', current && 'ring-2 ring-[var(--c-surface)]')}
              style={{ left: `${a}%`, width: `calc(${b - a}% - 2px)`, background: slotColor(s, subjects) }}
              title={`${s.period.label}: ${entryLabel(s)} (${s.period.start}–${s.period.end})`}
            />
          );
        })}
        {isToday && nowPct >= 0 && nowPct <= 100 && (
          <div className="absolute inset-y-0 w-0" style={{ left: `${nowPct}%` }} aria-hidden>
            <div className="absolute inset-y-0 -left-px w-0.5 rounded-full bg-ink" />
            <div className="absolute -left-[5px] -top-1 size-2.5 rounded-full bg-ink ring-2 ring-[var(--c-surface)]" />
          </div>
        )}
      </div>
      <div className="mt-1 flex justify-between text-[11.5px] text-ink-3 tnum">
        <span>{counting[0].period.start}</span>
        <span>{counting[counting.length - 1].period.end}</span>
      </div>
    </div>
  );
}

export function EntryFlags({ entry }: { entry: SlotEntry }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {entry.cancelled && <span className="rounded-md bg-[color-mix(in_oklab,var(--c-bad)_14%,transparent)] px-1.5 text-[11px] font-semibold text-ink">Entfällt</span>}
      {entry.substitution && <span className="rounded-md bg-[color-mix(in_oklab,var(--c-warn)_16%,transparent)] px-1.5 text-[11px] font-semibold text-ink">Vertretung</span>}
      {entry.roomChanged && !entry.substitution && <span className="rounded-md bg-[color-mix(in_oklab,var(--c-warn)_16%,transparent)] px-1.5 text-[11px] font-semibold text-ink">Raum</span>}
      {entry.extra && <span className="rounded-md bg-accent-soft px-1.5 text-[11px] font-semibold text-accent">Zusätzlich</span>}
    </span>
  );
}
