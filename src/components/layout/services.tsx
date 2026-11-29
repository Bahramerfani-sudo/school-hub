import { useEffect, useRef } from 'react';
import { usePwa } from '../../lib/pwa';
import { RefreshCw } from 'lucide-react';
import { addDays, berlinToEpoch, formatDate } from '../../domain/dates';
import { useStore } from '../../data/store';
import { markReminderFired } from '../../data/actions';
import { toast } from '../../data/toasts';
import { useMediaQuery } from '../../lib/hooks';
import { Button } from '../ui/primitives';

/** Wendet Design, Akzentfarbe und Bewegungseinstellung auf das Dokument an. */
export function ThemeSync() {
  const appearance = useStore((s) => s.data.settings.appearance);
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)');
  useEffect(() => {
    const dark = appearance.theme === 'dark' || (appearance.theme === 'system' && prefersDark);
    const root = document.documentElement;
    root.classList.toggle('dark', dark);
    root.setAttribute('data-accent', appearance.accent);
    root.classList.toggle('reduce-motion', appearance.reduceMotion);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0e1015' : '#f4f5f7');
    try {
      localStorage.setItem('school-hub-theme', JSON.stringify(appearance));
    } catch {
      /* Speicher nicht verfügbar */
    }
  }, [appearance, prefersDark]);
  return null;
}

/** Hält abgeleitete Daten (Auszeichnungen, Ziele) auch ohne Eingaben aktuell – z. B. nach Mitternacht. */
export function PeriodicSync() {
  useEffect(() => {
    const id = window.setInterval(() => useStore.getState().runSync(), 15 * 60_000);
    const onVis = () => document.visibilityState === 'visible' && useStore.getState().runSync();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);
  return null;
}

async function notify(title: string, body: string, tag: string) {
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, { body, tag, icon: './icons/icon-192.png', badge: './icons/icon-192.png' });
        return;
      }
    }
    new Notification(title, { body, tag, icon: './icons/icon-192.png' });
  } catch {
    /* Benachrichtigungen nicht verfügbar */
  }
}

/**
 * Lokale Erinnerungen – funktionieren, solange die App geöffnet ist (auch im Hintergrund-Tab).
 * Es gibt keinen Server: Push-Benachrichtigungen bei geschlossener App sind daher nicht möglich.
 */
export function ReminderService() {
  const enabled = useStore((s) => s.data.settings.reminders.enabled);
  const busy = useRef(false);
  useEffect(() => {
    if (!enabled) return;
    const check = () => {
      if (busy.current) return;
      busy.current = true;
      try {
        const { data } = useStore.getState();
        const r = data.settings.reminders;
        const fired = new Set(data.reminderLog.map((x) => x.id));
        const now = Date.now();
        const window6h = 6 * 3_600_000;
        const due: { key: string; title: string; body: string }[] = [];
        if (r.events) {
          for (const ev of data.events) {
            if (ev.reminderMinutes == null) continue;
            const at = berlinToEpoch(ev.date, ev.allDay ? '08:00' : ev.time ?? '08:00') - ev.reminderMinutes * 60_000;
            const key = `ev-${ev.id}-${ev.date}-${ev.time ?? ''}-${ev.reminderMinutes}`;
            if (now >= at && now - at < window6h && !fired.has(key)) due.push({ key, title: ev.title, body: `${formatDate(ev.date, 'medium')}${ev.time && !ev.allDay ? `, ${ev.time} Uhr` : ''}` });
          }
        }
        if (r.homework) {
          for (const hw of data.homework) {
            if (hw.status === 'erledigt') continue;
            const at = berlinToEpoch(addDays(hw.dueDate, -1), '17:00');
            const key = `hw-${hw.id}-${hw.dueDate}`;
            if (now >= at && now - at < window6h && !fired.has(key)) {
              const s = data.subjects.find((x) => x.id === hw.subjectId);
              due.push({ key, title: `Morgen fällig: ${hw.title}`, body: s?.name ?? 'Hausaufgabe' });
            }
          }
        }
        if (r.exams) {
          for (const ex of data.exams) {
            const at = berlinToEpoch(addDays(ex.date, -Math.max(0, r.examDaysBefore)), '17:00');
            const key = `ex-${ex.id}-${ex.date}-${r.examDaysBefore}`;
            if (now >= at && now - at < window6h && !fired.has(key)) {
              const s = data.subjects.find((x) => x.id === ex.subjectId);
              due.push({ key, title: `${ex.type === 'test' ? 'Test' : 'Klassenarbeit'} am ${formatDate(ex.date, 'medium')}`, body: `${s?.name ?? ''}: ${ex.title}` });
            }
          }
        }
        for (const d of due) {
          markReminderFired(d.key);
          toast({ tone: 'info', title: d.title, description: d.body, duration: 8000 });
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') void notify(d.title, d.body, d.key);
        }
      } finally {
        busy.current = false;
      }
    };
    check();
    const id = window.setInterval(check, 60_000);
    return () => window.clearInterval(id);
  }, [enabled]);
  return null;
}

/** Hinweis, wenn eine neue Version bereitsteht. */
export function PwaUpdater() {
  const needRefresh = usePwa((s) => s.needRefresh);
  const update = usePwa((s) => s.update);
  if (!needRefresh) return null;
  return (
    <div className="no-print mx-auto mb-4 flex max-w-[1240px] flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-[14px]" role="status">
      <RefreshCw className="size-4 text-accent" aria-hidden />
      <span className="flex-1">Eine neue Version von School Hub ist verfügbar.</span>
      <Button size="sm" variant="primary" onClick={() => void update?.()}>
        Jetzt aktualisieren
      </Button>
    </div>
  );
}
