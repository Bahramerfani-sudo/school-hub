import { create } from 'zustand';
import { syncMeasures } from '../domain/cards';
import { goalCurrentAverage, goalProgress } from '../domain/goals';
import { createDemoData } from '../domain/demo';
import { createInitialData } from '../domain/seed';
import { nowIso, todayISO } from '../domain/dates';
import { COLLECTIONS, type AppData, type CollectionName, type EntityOf, type Settings } from '../domain/types';
import { achievementInputs, earnedAchievements, getDerived } from './derived';
import { deleteDatabase, openPersistence, requestPersistentStorage, type Change, type Mode, type Persistence } from './db';
import { uid } from '../lib/id';
import { toast, useToasts } from './toasts';

export type Mutation =
  | { type: 'put'; table: CollectionName; value: EntityOf<CollectionName> }
  | { type: 'delete'; table: CollectionName; id: string }
  | { type: 'settings'; value: Settings };

export const put = <C extends CollectionName>(table: C, value: EntityOf<C>): Mutation => ({ type: 'put', table, value: value as EntityOf<CollectionName> });
export const del = (table: CollectionName, id: string): Mutation => ({ type: 'delete', table, id });

interface UndoEntry {
  label: string;
  changes?: Change[];
  snapshot?: AppData;
}

export interface CommitOptions {
  label?: string;
  undoable?: boolean;
  /** Erfolgsmeldung; false = keine Meldung */
  toast?: string | false;
  /** Rückgängig-Schaltfläche in der Meldung anbieten */
  offerUndo?: boolean;
}

interface StoreState {
  status: 'loading' | 'ready' | 'error';
  error: string | null;
  mode: Mode;
  storage: 'indexeddb' | 'memory';
  data: AppData;
  undoStack: UndoEntry[];
  saveError: string | null;
  lastSavedAt: number | null;
  init: (mode?: Mode) => Promise<void>;
  commit: (mutations: Mutation[], opts?: CommitOptions) => void;
  undo: () => void;
  replaceAll: (data: AppData, label: string) => Promise<void>;
  switchMode: (mode: Mode) => Promise<void>;
  resetAll: () => Promise<void>;
  runSync: () => void;
  reloadFromStorage: () => Promise<void>;
}

const MODE_KEY = 'school-hub-mode';
const MAX_UNDO = 50;
let persistence: Persistence | null = null;
let channel: BroadcastChannel | null = null;

function storedMode(): Mode {
  try {
    return localStorage.getItem(MODE_KEY) === 'demo' ? 'demo' : 'real';
  } catch {
    return 'real';
  }
}

function rememberMode(mode: Mode) {
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    /* Speicher nicht verfügbar */
  }
}

/** Ergänzt fehlende Sammlungen (z. B. nach Updates) und hält das Schema aktuell. */
export function normalizeData(raw: AppData, today: string, nowTs: string): AppData {
  const base = createInitialData(today, nowTs);
  const out = { ...raw } as AppData;
  for (const c of COLLECTIONS) if (!Array.isArray(out[c])) (out as unknown as Record<string, unknown>)[c] = [];
  out.settings = {
    ...base.settings,
    ...raw.settings,
    grading: { ...base.settings.grading, ...raw.settings?.grading, plusMinus: { ...base.settings.grading.plusMinus, ...raw.settings?.grading?.plusMinus } },
    appearance: { ...base.settings.appearance, ...raw.settings?.appearance },
    reminders: { ...base.settings.reminders, ...raw.settings?.reminders },
    groups: { ...base.settings.groups, ...raw.settings?.groups },
    profile: { ...base.settings.profile, ...raw.settings?.profile },
  };
  return out;
}

function applyMutations(data: AppData, mutations: Mutation[]): { data: AppData; changes: Change[] } {
  const next = { ...data } as AppData;
  const touched = new Set<string>();
  const changes: Change[] = [];
  for (const m of mutations) {
    if (m.type === 'settings') {
      changes.push({ table: 'settings', id: 'settings', before: next.settings, after: m.value });
      next.settings = m.value;
      continue;
    }
    if (!touched.has(m.table)) {
      (next as unknown as Record<string, unknown[]>)[m.table] = [...(next[m.table] as unknown[])];
      touched.add(m.table);
    }
    const list = next[m.table] as { id: string }[];
    const id = m.type === 'put' ? (m.value as { id: string }).id : m.id;
    const idx = list.findIndex((x) => x.id === id);
    const before = idx >= 0 ? list[idx] : null;
    if (m.type === 'put') {
      if (idx >= 0) list[idx] = m.value as { id: string };
      else list.push(m.value as { id: string });
      changes.push({ table: m.table, id, before, after: m.value });
    } else if (idx >= 0) {
      list.splice(idx, 1);
      changes.push({ table: m.table, id, before, after: null });
    }
  }
  return { data: next, changes };
}

function applyChanges(data: AppData, changes: Change[]): AppData {
  const muts: Mutation[] = changes.map((c) => {
    if (c.table === 'settings') return { type: 'settings', value: c.after as Settings };
    return c.after ? { type: 'put', table: c.table, value: c.after as EntityOf<CollectionName> } : { type: 'delete', table: c.table, id: c.id };
  });
  return applyMutations(data, muts).data;
}

/** Abgeleitete, gespeicherte Datensätze (Maßnahmen, Auszeichnungen, Ziel-Status) – idempotent. */
export function syncMutations(data: AppData, today: string, nowTs: string): Mutation[] {
  const muts: Mutation[] = [];
  const d = getDerived(data, today);
  const { creates, updates } = syncMeasures(d.timeline.crossings, data.measures, nowTs, () => uid('m'));
  for (const m of [...creates, ...updates]) muts.push(put('measures', m));

  for (const g of data.goals) {
    if (g.archived) continue;
    let changed = false;
    const next = { ...g };
    if ((g.kind === 'overall_average' || g.kind === 'subject_average') && g.baseline == null) {
      const cur = goalCurrentAverage(g, d.goalContext);
      if (cur != null) {
        next.baseline = cur;
        changed = true;
      }
    }
    const p = goalProgress(next, d.goalContext);
    if (!p.live && p.achieved && !g.achievedAt) {
      next.achievedAt = nowTs;
      changed = true;
    }
    if (changed) muts.push(put('goals', { ...next, updatedAt: nowTs }));
  }

  const have = new Set(data.achievements.map((a) => a.id));
  for (const id of earnedAchievements(achievementInputs(data, d))) {
    if (!have.has(id)) muts.push(put('achievements', { id, earnedAt: nowTs }));
  }
  return muts;
}

function broadcast(mode: Mode) {
  try {
    channel?.postMessage({ type: 'changed', mode });
  } catch {
    /* ignorieren */
  }
}

export const useStore = create<StoreState>((set, get) => {
  const persist = (changes: Change[]) => {
    if (!persistence || !changes.length) return;
    persistence
      .apply(changes)
      .then(() => {
        set({ saveError: null, lastSavedAt: Date.now() });
        broadcast(get().mode);
      })
      .catch((err: unknown) => {
        console.error(err);
        set({ saveError: 'Änderungen konnten nicht gespeichert werden.' });
        toast({ tone: 'error', title: 'Speichern fehlgeschlagen', description: 'Bitte exportiere eine Sicherung und lade die App neu.' });
      });
  };

  return {
    status: 'loading',
    error: null,
    mode: 'real',
    storage: 'indexeddb',
    data: createInitialData(todayISO(), nowIso()),
    undoStack: [],
    saveError: null,
    lastSavedAt: null,

    async init(mode = storedMode()) {
      set({ status: 'loading', error: null });
      try {
        persistence?.close();
        persistence = await openPersistence(mode);
        const today = todayISO();
        const ts = nowIso();
        let data = await persistence.load();
        if (!data) {
          data = mode === 'demo' ? createDemoData(today, ts) : createInitialData(today, ts);
          await persistence.saveAll(data);
        }
        data = normalizeData(data, today, ts);
        const sync = syncMutations(data, today, ts);
        const { data: synced, changes } = applyMutations(data, sync);
        if (changes.length) await persistence.apply(changes);
        rememberMode(mode);
        set({ status: 'ready', data: synced, mode, storage: persistence.kind, undoStack: [], saveError: null });
        if (typeof BroadcastChannel !== 'undefined' && !channel) {
          channel = new BroadcastChannel('school-hub');
          channel.onmessage = (ev: MessageEvent<{ type: string; mode: Mode }>) => {
            if (ev.data?.type === 'changed' && ev.data.mode === get().mode) void get().reloadFromStorage();
          };
        }
        if (mode === 'real' && persistence.kind === 'indexeddb') void requestPersistentStorage();
      } catch (err) {
        console.error(err);
        set({ status: 'error', error: err instanceof Error ? err.message : String(err) });
      }
    },

    async reloadFromStorage() {
      if (!persistence) return;
      const loaded = await persistence.load();
      if (loaded) set({ data: normalizeData(loaded, todayISO(), nowIso()) });
    },

    commit(mutations, opts = {}) {
      const { label = 'Änderung', undoable = true, toast: message, offerUndo } = opts;
      const ts = nowIso();
      const first = applyMutations(get().data, mutations);
      if (!first.changes.length) return;
      const second = applyMutations(first.data, syncMutations(first.data, todayISO(), ts));
      const changes = [...first.changes, ...second.changes];
      set((s) => ({
        data: second.data,
        undoStack: undoable ? [...s.undoStack, { label, changes }].slice(-MAX_UNDO) : s.undoStack,
      }));
      persist(changes);
      if (message) {
        toast({
          tone: 'success',
          title: message,
          action: undoable && offerUndo ? { label: 'Rückgängig', onClick: () => get().undo() } : undefined,
          undo: undoable && offerUndo,
        });
      } else if (undoable) {
        useToasts.getState().clearUndo();
      }
    },

    undo() {
      useToasts.getState().clearUndo();
      const stack = get().undoStack;
      const entry = stack[stack.length - 1];
      if (!entry) {
        toast({ tone: 'info', title: 'Nichts zum Rückgängigmachen' });
        return;
      }
      if (entry.snapshot) {
        const snap = entry.snapshot;
        set({ undoStack: stack.slice(0, -1), data: snap });
        persistence?.saveAll(snap).then(() => broadcast(get().mode)).catch(() => set({ saveError: 'Wiederherstellung konnte nicht gespeichert werden.' }));
        toast({ tone: 'info', title: `Rückgängig: ${entry.label}` });
        return;
      }
      const inverse: Change[] = [...(entry.changes ?? [])].reverse().map((c) => ({ table: c.table, id: c.id, before: c.after, after: c.before }));
      const data = applyChanges(get().data, inverse);
      set({ data, undoStack: stack.slice(0, -1) });
      persist(inverse);
      toast({ tone: 'info', title: `Rückgängig: ${entry.label}` });
    },

    async replaceAll(next, label) {
      const prev = get().data;
      const today = todayISO();
      const ts = nowIso();
      let data = normalizeData(next, today, ts);
      data = applyMutations(data, syncMutations(data, today, ts)).data;
      await persistence?.saveAll(data);
      set((s) => ({ data, undoStack: [...s.undoStack, { label, snapshot: prev }].slice(-MAX_UNDO) }));
      broadcast(get().mode);
    },

    async switchMode(mode) {
      if (mode === get().mode) return;
      await get().init(mode);
    },

    async resetAll() {
      const mode = get().mode;
      const prev = get().data;
      const fresh = mode === 'demo' ? createDemoData(todayISO(), nowIso()) : createInitialData(todayISO(), nowIso());
      fresh.settings.onboarded = mode === 'demo';
      await persistence?.saveAll(fresh);
      set((s) => ({ data: fresh, undoStack: [...s.undoStack, { label: 'Alle Daten zurückgesetzt', snapshot: prev }] }));
      broadcast(mode);
    },

    runSync() {
      const ts = nowIso();
      const muts = syncMutations(get().data, todayISO(), ts);
      if (muts.length) get().commit(muts, { undoable: false });
    },
  };
});

export async function exitDemoAndDelete(): Promise<void> {
  await useStore.getState().switchMode('real');
  await deleteDatabase('demo');
}

export const useData = () => useStore((s) => s.data);
export const useSettings = () => useStore((s) => s.data.settings);
