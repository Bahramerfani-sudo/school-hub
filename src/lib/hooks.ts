import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { todayISO } from '../domain/dates';
import { useStore } from '../data/store';
import { getDerived, type Derived } from '../data/derived';

/** Aktuelle Zeit, aktualisiert im angegebenen Intervall (synchronisiert auf volle Sekunden). */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer: number;
    const tick = () => {
      setNow(Date.now());
      const delay = intervalMs >= 1000 ? intervalMs - (Date.now() % 1000) : intervalMs;
      timer = window.setTimeout(tick, delay);
    };
    timer = window.setTimeout(tick, intervalMs - (Date.now() % Math.min(intervalMs, 1000)));
    const onVis = () => {
      if (document.visibilityState === 'visible') setNow(Date.now());
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [intervalMs]);
  return now;
}

/** Heutiges Datum in Europe/Berlin – wechselt automatisch um Mitternacht. */
export function useToday(): string {
  const now = useNow(30_000);
  return useMemo(() => todayISO(now), [now]);
}

/** Abgeleitete Kennzahlen – aktualisieren sich automatisch bei jeder Datenänderung. */
export function useDerived(): Derived {
  const data = useStore((s) => s.data);
  const today = useToday();
  return getDerived(data, today);
}

function subscribeMedia(query: string) {
  return (cb: () => void) => {
    const m = window.matchMedia(query);
    m.addEventListener('change', cb);
    return () => m.removeEventListener('change', cb);
  };
}

export function useMediaQuery(query: string): boolean {
  const subscribe = useMemo(() => subscribeMedia(query), [query]);
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} – School Hub` : 'School Hub';
  }, [title]);
}
