import {
  CalendarDays,
  CalendarRange,
  ChartColumn,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  NotebookPen,
  RectangleVertical,
  ScrollText,
  Settings,
  Target,
  Ticket,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  short?: string;
  icon: LucideIcon;
  /** Tastenkürzel nach „g“ */
  key: string;
  /** Trennlinie davor (Gruppierung ohne zusätzliche Überschriften) */
  gap?: boolean;
}

/** Reihenfolge wie im Auftrag vorgegeben. */
export const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', short: 'Heute', icon: LayoutDashboard, key: 'd' },
  { to: '/noten', label: 'Noten', icon: GraduationCap, key: 'n', gap: true },
  { to: '/stundenplan', label: 'Stundenplan', short: 'Plan', icon: CalendarRange, key: 's' },
  { to: '/karten', label: 'Gelbe Karten', short: 'Karten', icon: RectangleVertical, key: 'c', gap: true },
  { to: '/joker', label: 'Joker', icon: Ticket, key: 'j' },
  { to: '/hausaufgaben', label: 'Hausaufgaben', short: 'Aufgaben', icon: NotebookPen, key: 'h', gap: true },
  { to: '/pruefungen', label: 'Klassenarbeiten & Tests', short: 'Prüfungen', icon: ClipboardList, key: 'p' },
  { to: '/kalender', label: 'Kalender', icon: CalendarDays, key: 'k' },
  { to: '/regeln', label: 'Schulregeln', short: 'Regeln', icon: ScrollText, key: 'r', gap: true },
  { to: '/statistiken', label: 'Statistiken', short: 'Statistik', icon: ChartColumn, key: 't' },
  { to: '/ziele', label: 'Ziele', icon: Target, key: 'z' },
];

export const SETTINGS_NAV: NavItem = { to: '/einstellungen', label: 'Einstellungen', icon: Settings, key: 'e' };

export const ALL_NAV = [...NAV, SETTINGS_NAV];
