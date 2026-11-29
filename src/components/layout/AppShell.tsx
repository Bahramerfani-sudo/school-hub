import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Command, FlaskConical, HardDriveDownload, Moon, Plus, Search, Sun, TriangleAlert, X } from 'lucide-react';
import { useStore, exitDemoAndDelete } from '../../data/store';
import { updateSettings } from '../../data/actions';
import { useMediaQuery } from '../../lib/hooks';
import { cn } from '../../lib/cn';
import { ALL_NAV, NAV, SETTINGS_NAV, type NavItem } from './nav';
import { Avatar, LogoMark } from './Brand';
import { CommandPalette, usePalette } from './CommandPalette';
import { DialogHost } from '../forms/DialogHost';
import { openDialog, useDialogs } from '../forms/dialogs';
import { Toaster } from '../ui/Toaster';
import { Dialog } from '../ui/Dialog';
import { Button, IconButton, Kbd } from '../ui/primitives';
import { PeriodicSync, PwaUpdater, ReminderService, ThemeSync } from './services';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const MOD = isMac ? '⌘' : 'Strg';

function isTyping(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable;
}

function useThemeToggle() {
  const theme = useStore((s) => s.data.settings.appearance.theme);
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)');
  const dark = theme === 'dark' || (theme === 'system' && prefersDark);
  return { dark, toggle: () => updateSettings((s) => ({ ...s, appearance: { ...s.appearance, theme: dark ? 'light' : 'dark' } })) };
}

function SideLink({ item, compact }: { item: NavItem; compact: boolean }) {
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      title={compact ? item.label : undefined}
      className={({ isActive }) =>
        cn(
          'group flex items-center gap-3 rounded-xl text-[14px] font-medium transition-colors',
          compact ? 'size-11 justify-center' : 'h-9 px-3',
          isActive ? 'bg-surface text-ink shadow-[0_0_0_1px_var(--c-line)]' : 'text-ink-2 hover:bg-[color-mix(in_oklab,var(--c-ink)_5%,transparent)] hover:text-ink',
        )
      }
    >
      {({ isActive }) => (
        <>
          <item.icon className={cn('size-[18px] shrink-0', isActive ? 'text-accent' : 'text-ink-3 group-hover:text-ink-2')} strokeWidth={1.9} aria-hidden />
          {!compact && <span className="truncate">{item.label}</span>}
          {compact && <span className="sr-only">{item.label}</span>}
        </>
      )}
    </NavLink>
  );
}

function Sidebar() {
  const compact = !useMediaQuery('(min-width: 1100px)');
  const profile = useStore((s) => s.data.settings.profile);
  const setPalette = usePalette((s) => s.setOpen);
  const { dark, toggle } = useThemeToggle();
  return (
    <aside className={cn('no-print sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-page md:flex', compact ? 'w-[76px] items-center px-2' : 'w-[252px] px-3')} aria-label="Hauptnavigation">
      <div className={cn('flex items-center gap-2.5 pb-4 pt-5', compact ? 'justify-center' : 'px-2')}>
        <LogoMark />
        {!compact && <span className="font-display text-[18px] font-semibold tracking-tight">School Hub</span>}
      </div>
      <button
        type="button"
        onClick={() => setPalette(true)}
        className={cn('mb-3 flex items-center gap-2 rounded-xl border border-line bg-surface text-[13.5px] text-ink-3 transition-colors hover:border-line-strong hover:text-ink-2', compact ? 'size-11 justify-center' : 'h-9 px-3')}
        aria-label={compact ? 'Suchen' : undefined}
        aria-keyshortcuts="Control+K Meta+K"
        title={compact ? `Suchen (${MOD}+K)` : undefined}
      >
        <Search className="size-4 shrink-0" aria-hidden />
        {!compact && (
          <>
            <span className="flex-1 text-left">Suchen …</span>
            <Kbd>{MOD} K</Kbd>
          </>
        )}
      </button>
      <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto no-scrollbar">
        {NAV.map((item) => (
          <div key={item.to} className={cn(item.gap && 'mt-3')}>
            <SideLink item={item} compact={compact} />
          </div>
        ))}
      </nav>
      <div className={cn('flex flex-col gap-1 border-t border-line py-3', compact && 'items-center')}>
        <SideLink item={SETTINGS_NAV} compact={compact} />
        <div className={cn('mt-1 flex items-center gap-2', compact ? 'flex-col' : 'px-1')}>
          <NavLink to="/einstellungen" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1.5 hover:bg-[color-mix(in_oklab,var(--c-ink)_5%,transparent)]" title="Profil">
            <Avatar profile={profile} size={32} />
            {!compact && (
              <span className="min-w-0">
                <span className="block truncate text-[13.5px] font-semibold">{profile.name || 'Profil einrichten'}</span>
                <span className="block truncate text-[12px] text-ink-3">{[profile.className && `Klasse ${profile.className}`, profile.school].filter(Boolean).join(', ') || 'Name, Klasse, Schule'}</span>
              </span>
            )}
          </NavLink>
          <IconButton icon={dark ? Sun : Moon} label={dark ? 'Helles Design' : 'Dunkles Design'} size="sm" onClick={toggle} />
        </div>
      </div>
    </aside>
  );
}

function MobileTopBar() {
  const setPalette = usePalette((s) => s.setOpen);
  const profile = useStore((s) => s.data.settings.profile);
  const navigate = useNavigate();
  return (
    <header className="no-print safe-top sticky top-0 z-30 border-b border-line bg-[color-mix(in_oklab,var(--c-page)_86%,transparent)] backdrop-blur-xl md:hidden">
      <div className="flex h-14 items-center gap-2 px-4">
        <NavLink to="/" className="flex items-center gap-2" aria-label="School Hub – Dashboard">
          <LogoMark className="size-7" />
          <span className="font-display text-[17px] font-semibold tracking-tight">School Hub</span>
        </NavLink>
        <div className="ml-auto flex items-center gap-1">
          <IconButton icon={Search} label="Suchen" onClick={() => setPalette(true)} />
          <button type="button" onClick={() => navigate('/einstellungen')} className="rounded-full p-1" aria-label="Einstellungen und Profil">
            <Avatar profile={profile} size={30} />
          </button>
        </div>
      </div>
    </header>
  );
}

const TAB_ITEMS = ['/', '/stundenplan', '+', '/noten', 'more'] as const;

function MobileTabBar() {
  const [more, setMore] = useState(false);
  const location = useLocation();
  const inMore = !['/', '/stundenplan', '/noten'].some((p) => (p === '/' ? location.pathname === '/' : location.pathname.startsWith(p)));
  useEffect(() => setMore(false), [location.pathname]);
  return (
    <>
      <nav className="no-print safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-[color-mix(in_oklab,var(--c-surface)_88%,transparent)] backdrop-blur-xl md:hidden" aria-label="Navigation">
        <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-center px-2">
          {TAB_ITEMS.map((t) => {
            if (t === '+') {
              return (
                <div key={t} className="flex justify-center">
                  <button type="button" onClick={() => openDialog({ kind: 'quickAdd' })} className="flex size-12 items-center justify-center rounded-2xl bg-accent text-accent-ink shadow-[0_6px_16px_-6px_var(--c-accent)] transition-transform active:scale-95" aria-label="Schnell eintragen">
                    <Plus className="size-6" strokeWidth={2.2} aria-hidden />
                  </button>
                </div>
              );
            }
            if (t === 'more') {
              return (
                <button key={t} type="button" onClick={() => setMore(true)} className={cn('flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold', inMore ? 'text-accent' : 'text-ink-3')} aria-haspopup="dialog">
                  <Command className="size-[22px]" strokeWidth={1.8} aria-hidden />
                  Mehr
                </button>
              );
            }
            const item = ALL_NAV.find((n) => n.to === t)!;
            return (
              <NavLink key={t} to={t} end={t === '/'} className={({ isActive }) => cn('flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold', isActive ? 'text-accent' : 'text-ink-3')}>
                <item.icon className="size-[22px]" strokeWidth={1.8} aria-hidden />
                {item.short ?? item.label}
              </NavLink>
            );
          })}
        </div>
      </nav>
      <Dialog open={more} onClose={() => setMore(false)} title="Alle Bereiche">
        <div className="grid grid-cols-3 gap-2 pb-2">
          {ALL_NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => cn('flex flex-col items-center gap-2 rounded-2xl border px-2 py-3 text-center text-[12.5px] font-semibold', isActive ? 'border-transparent bg-accent-soft text-accent' : 'border-line text-ink-2')}>
              <n.icon className="size-5" strokeWidth={1.9} aria-hidden />
              <span className="leading-tight">{n.short ?? n.label}</span>
            </NavLink>
          ))}
        </div>
      </Dialog>
    </>
  );
}

function Banner({ icon: I, tone, children, action }: { icon: typeof X; tone: 'accent' | 'warn'; children: ReactNode; action?: ReactNode }) {
  return (
    <div className={cn('no-print mb-4 flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-[13.5px]', tone === 'accent' ? 'bg-accent-soft text-ink' : 'bg-[color-mix(in_oklab,var(--c-warn)_14%,transparent)] text-ink')} role="status">
      <I className={cn('size-[18px] shrink-0', tone === 'accent' ? 'text-accent' : 'text-warn')} strokeWidth={2} aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  );
}

function Banners() {
  const mode = useStore((s) => s.mode);
  const storage = useStore((s) => s.storage);
  const saveError = useStore((s) => s.saveError);
  return (
    <>
      {mode === 'demo' && (
        <Banner
          icon={FlaskConical}
          tone="accent"
          action={
            <Button size="sm" variant="secondary" onClick={() => void exitDemoAndDelete()}>
              Demo beenden
            </Button>
          }
        >
          <strong>Demo-Modus:</strong> <span className="sm:hidden">nur Beispieldaten.</span>
          <span className="hidden sm:inline">Du siehst klar gekennzeichnete Beispieldaten in einer eigenen Datenbank. Deine echten Daten bleiben unberührt.</span>
        </Banner>
      )}
      {storage === 'memory' && (
        <Banner icon={TriangleAlert} tone="warn">
          Dein Browser erlaubt hier keinen dauerhaften Speicher. Änderungen gehen beim Schließen verloren – exportiere regelmäßig eine Sicherung (Einstellungen → Daten).
        </Banner>
      )}
      {saveError && (
        <Banner icon={HardDriveDownload} tone="warn">
          {saveError} Exportiere sicherheitshalber eine Sicherung.
        </Banner>
      )}
    </>
  );
}

const SHORTCUTS: [string[], string][] = [
  [[MOD, 'K'], 'Suche und Befehle öffnen'],
  [['/'], 'Suche öffnen'],
  [['N'], 'Schnell eintragen'],
  [[MOD, 'Z'], 'Letzte Änderung rückgängig'],
  [['?'], 'Diese Übersicht'],
  [['Esc'], 'Dialog schließen'],
  ...ALL_NAV.map((n): [string[], string] => [['G', n.key.toUpperCase()], n.label]),
];

function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Tastenkürzel" description="Funktionieren, solange kein Eingabefeld aktiv ist.">
      <ul className="grid grid-cols-1 gap-x-6 gap-y-2 pb-2 sm:grid-cols-2">
        {SHORTCUTS.map(([keys, label]) => (
          <li key={label} className="flex items-center justify-between gap-3 text-[13.5px]">
            <span className="text-ink-2">{label}</span>
            <span className="flex gap-1">
              {keys.map((k) => (
                <Kbd key={k}>{k}</Kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

function useGlobalShortcuts(openHelp: () => void) {
  const navigate = useNavigate();
  const pending = useRef<number | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        usePalette.getState().setOpen(!usePalette.getState().open);
        return;
      }
      if (isTyping(document.activeElement)) return;
      const dialogOpen = useDialogs.getState().stack.length > 0 || usePalette.getState().open || !!document.querySelector('[role="dialog"]');
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (dialogOpen) return;
        e.preventDefault();
        useStore.getState().undo();
        return;
      }
      if (mod || e.altKey || dialogOpen) return;
      if (pending.current) {
        window.clearTimeout(pending.current);
        pending.current = null;
        const item = ALL_NAV.find((n) => n.key === e.key.toLowerCase());
        if (item) {
          e.preventDefault();
          navigate(item.to);
        }
        return;
      }
      if (e.key === 'g') {
        pending.current = window.setTimeout(() => (pending.current = null), 900);
        return;
      }
      if (e.key === '/') {
        e.preventDefault();
        usePalette.getState().setOpen(true);
      } else if (e.key === '?') {
        e.preventDefault();
        openHelp();
      } else if (e.key === 'n') {
        e.preventDefault();
        openDialog({ kind: 'quickAdd' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, openHelp]);
}

export function AppShell() {
  const [help, setHelp] = useState(false);
  useGlobalShortcuts(() => setHelp(true));
  const location = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [location.pathname]);
  return (
    <div className="min-h-dvh md:flex">
      <ThemeSync />
      <PeriodicSync />
      <ReminderService />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[90] focus:rounded-xl focus:bg-surface focus:px-4 focus:py-2 focus:shadow-lg">
        Zum Inhalt springen
      </a>
      <Sidebar />
      <div className="min-w-0 flex-1">
        <MobileTopBar />
        <main id="main" className="print-full mx-auto w-full max-w-[1240px] px-4 pb-[calc(96px+env(safe-area-inset-bottom))] pt-5 sm:px-6 md:px-8 md:pb-14 md:pt-8">
          <PwaUpdater />
          <Banners />
          <Outlet />
        </main>
      </div>
      <MobileTabBar />
      <CommandPalette />
      <DialogHost />
      <ShortcutsDialog open={help} onClose={() => setHelp(false)} />
      <Toaster />
    </div>
  );
}

export function PageHeader({ title, description, actions, className }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 md:mb-8', className)}>
      <div className="min-w-0">
        <h1 className="font-display text-[28px] font-semibold leading-[1.15] text-ink md:text-[34px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-[14.5px] leading-relaxed text-ink-3">{description}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
