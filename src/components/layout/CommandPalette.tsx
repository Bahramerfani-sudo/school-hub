import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  CalendarDays,
  CalendarPlus,
  ClipboardList,
  CornerDownLeft,
  Download,
  FileText,
  GraduationCap,
  Moon,
  NotebookPen,
  RectangleVertical,
  ScrollText,
  Search,
  Target,
  Ticket,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import { create } from 'zustand';
import { buildDataIndex, searchItems, type SearchItem, type SearchKind } from '../../domain/search';
import { useStore } from '../../data/store';
import { updateSettings } from '../../data/actions';
import { openDialog } from '../forms/dialogs';
import { ALL_NAV } from './nav';
import { cn } from '../../lib/cn';
import { Kbd } from '../ui/primitives';
import { exportBackup } from '../../lib/files';

interface PaletteState {
  open: boolean;
  setOpen: (v: boolean) => void;
}
export const usePalette = create<PaletteState>((set) => ({ open: false, setOpen: (open) => set({ open }) }));

const KIND_LABEL: Record<SearchKind, string> = {
  action: 'Aktionen',
  page: 'Bereiche',
  subject: 'Fächer',
  grade: 'Noten',
  homework: 'Hausaufgaben',
  exam: 'Prüfungen',
  event: 'Termine',
  card: 'Gelbe Karten',
  rule: 'Regeln',
  goal: 'Ziele',
  joker: 'Joker',
};

const KIND_ICON: Partial<Record<SearchKind, LucideIcon>> = {
  subject: BookOpen,
  grade: GraduationCap,
  homework: NotebookPen,
  exam: ClipboardList,
  event: CalendarDays,
  card: RectangleVertical,
  rule: ScrollText,
  goal: Target,
  joker: Ticket,
};

const ACTIONS: (SearchItem & { icon: LucideIcon })[] = [
  { id: 'a-grade', kind: 'action', title: 'Note eintragen', keywords: 'neu hinzufügen', action: 'grade', icon: GraduationCap },
  { id: 'a-card', kind: 'action', title: 'Gelbe Karte eintragen', keywords: 'neu regelverstoß', action: 'card', icon: RectangleVertical },
  { id: 'a-hw', kind: 'action', title: 'Hausaufgabe eintragen', keywords: 'neu', action: 'homework', icon: NotebookPen },
  { id: 'a-test', kind: 'action', title: 'Test eintragen', keywords: 'neu prüfung', action: 'test', icon: ClipboardList },
  { id: 'a-ka', kind: 'action', title: 'Klassenarbeit eintragen', keywords: 'neu prüfung', action: 'ka', icon: FileText },
  { id: 'a-event', kind: 'action', title: 'Termin eintragen', keywords: 'neu kalender erinnerung', action: 'event', icon: CalendarPlus },
  { id: 'a-theme', kind: 'action', title: 'Hell/Dunkel umschalten', keywords: 'dark mode design theme', action: 'theme', icon: Moon },
  { id: 'a-undo', kind: 'action', title: 'Letzte Änderung rückgängig machen', keywords: 'undo zurück', action: 'undo', icon: Undo2 },
  { id: 'a-export', kind: 'action', title: 'Sicherung exportieren (JSON)', keywords: 'backup export daten', action: 'export', icon: Download },
];

export function CommandPalette() {
  const open = usePalette((s) => s.open);
  const setOpen = usePalette((s) => s.setOpen);
  const data = useStore((s) => s.data);
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const index = useMemo(() => {
    if (!open) return [];
    const pages: SearchItem[] = ALL_NAV.map((n) => ({ id: `page-${n.to}`, kind: 'page', title: n.label, to: n.to, keywords: n.short }));
    return [...ACTIONS, ...pages, ...buildDataIndex(data)];
  }, [open, data]);

  const results = useMemo(() => {
    if (!query.trim()) return [...ACTIONS.slice(0, 6), ...index.filter((i) => i.kind === 'page')];
    return searchItems(query, index, 40);
  }, [query, index]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);
  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  if (!open) return null;

  const run = (item: SearchItem) => {
    setOpen(false);
    if (item.to) {
      navigate(item.to);
      return;
    }
    switch (item.action) {
      case 'grade':
        return openDialog({ kind: 'grade' });
      case 'card':
        return openDialog({ kind: 'card' });
      case 'homework':
        return openDialog({ kind: 'homework' });
      case 'test':
        return openDialog({ kind: 'exam', defaults: { type: 'test' } });
      case 'ka':
        return openDialog({ kind: 'exam', defaults: { type: 'klassenarbeit' } });
      case 'event':
        return openDialog({ kind: 'event' });
      case 'theme': {
        const dark = document.documentElement.classList.contains('dark');
        return updateSettings((s) => ({ ...s, appearance: { ...s.appearance, theme: dark ? 'light' : 'dark' } }));
      }
      case 'undo':
        return useStore.getState().undo();
      case 'export':
        return exportBackup();
    }
  };

  const groups: { kind: SearchKind; items: { item: SearchItem; idx: number }[] }[] = [];
  results.forEach((item, idx) => {
    let g = groups.find((x) => x.kind === item.kind);
    if (!g) groups.push((g = { kind: item.kind, items: [] }));
    g.items.push({ item, idx });
  });
  const ordered = groups.flatMap((g) => g.items);

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-start justify-center p-3 pt-[8vh] sm:p-6 sm:pt-[12vh]" role="presentation">
      <div className="absolute inset-0 animate-fade bg-[rgb(8_10_16/0.45)] backdrop-blur-[2px]" onClick={() => setOpen(false)} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label="Suche und Befehle" className="relative w-full max-w-xl animate-pop overflow-hidden rounded-[22px] border border-line bg-surface shadow-[var(--shadow-pop)]">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-[18px] shrink-0 text-ink-3" aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                setOpen(false);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((a) => Math.min(ordered.length - 1, a + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                const hit = ordered.find((o) => o.idx === active);
                if (hit) run(hit.item);
              }
            }}
            placeholder="Suchen oder Befehl eingeben …"
            aria-label="Suchen"
            aria-controls="palette-results"
            aria-activedescendant={`palette-item-${active}`}
            className="h-14 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-3"
          />
          <Kbd>Esc</Kbd>
        </div>
        <div ref={listRef} id="palette-results" aria-label="Ergebnisse" role="listbox" className="max-h-[60vh] overflow-y-auto p-2">
          {!results.length && <p className="px-3 py-8 text-center text-[14px] text-ink-3">Keine Treffer für „{query}“.</p>}
          {groups.map((g) => (
            <div key={g.kind} className="mb-1">
              <div className="px-3 pb-1 pt-2 text-[12px] font-semibold text-ink-3">{KIND_LABEL[g.kind]}</div>
              {g.items.map(({ item, idx }) => {
                const nav = ALL_NAV.find((n) => n.to === item.to && item.kind === 'page');
                const I = (item as { icon?: LucideIcon }).icon ?? nav?.icon ?? KIND_ICON[item.kind] ?? Search;
                return (
                  <button
                    key={item.id}
                    id={`palette-item-${idx}`}
                    data-idx={idx}
                    role="option"
                    aria-selected={idx === active}
                    type="button"
                    onMouseMove={() => setActive(idx)}
                    onClick={() => run(item)}
                    className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left', idx === active ? 'bg-accent-soft' : 'hover:bg-sunken')}
                  >
                    <I className={cn('size-[18px] shrink-0', idx === active ? 'text-accent' : 'text-ink-3')} strokeWidth={1.9} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium text-ink">{item.title}</span>
                      {item.subtitle && <span className="block truncate text-[12.5px] text-ink-3">{item.subtitle}</span>}
                    </span>
                    {idx === active && <CornerDownLeft className="size-4 shrink-0 text-ink-3" aria-hidden />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="flex items-center gap-4 border-t border-line bg-raised px-4 py-2 text-[12px] text-ink-3">
          <span className="inline-flex items-center gap-1">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> auswählen
          </span>
          <span className="inline-flex items-center gap-1">
            <Kbd>↵</Kbd> öffnen
          </span>
          <span className="ml-auto hidden items-center gap-1 sm:inline-flex">
            <Kbd>?</Kbd> Tastenkürzel
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
