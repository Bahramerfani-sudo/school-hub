import Dexie, { type Table } from 'dexie';
import { COLLECTIONS, type AppData, type CollectionName, type Settings } from '../domain/types';

export type Mode = 'real' | 'demo';
export const DB_NAMES: Record<Mode, string> = { real: 'school-hub', demo: 'school-hub-demo' };

export interface Change {
  table: CollectionName | 'settings';
  id: string;
  before: unknown | null;
  after: unknown | null;
}

export interface Persistence {
  kind: 'indexeddb' | 'memory';
  load(): Promise<AppData | null>;
  saveAll(data: AppData): Promise<void>;
  apply(changes: Change[]): Promise<void>;
  destroy(): Promise<void>;
  close(): void;
}

interface KV {
  key: string;
  value: unknown;
}

class SchoolDB extends Dexie {
  kv!: Table<KV, string>;
  constructor(name: string) {
    super(name);
    const stores: Record<string, string> = { kv: 'key' };
    for (const c of COLLECTIONS) stores[c] = 'id';
    this.version(1).stores(stores);
  }
  collection(name: CollectionName): Table<{ id: string }, string> {
    return this.table(name);
  }
}

class IndexedDbPersistence implements Persistence {
  kind = 'indexeddb' as const;
  constructor(private db: SchoolDB) {}

  async load(): Promise<AppData | null> {
    const settingsRow = await this.db.kv.get('settings');
    if (!settingsRow) return null;
    const out: Record<string, unknown> = { settings: settingsRow.value as Settings };
    await Promise.all(
      COLLECTIONS.map(async (c) => {
        out[c] = await this.db.collection(c).toArray();
      }),
    );
    return out as unknown as AppData;
  }

  async saveAll(data: AppData): Promise<void> {
    const tables = [this.db.kv, ...COLLECTIONS.map((c) => this.db.collection(c))];
    await this.db.transaction('rw', tables, async () => {
      for (const c of COLLECTIONS) {
        const t = this.db.collection(c);
        await t.clear();
        if (data[c].length) await t.bulkPut(data[c] as { id: string }[]);
      }
      await this.db.kv.put({ key: 'settings', value: data.settings });
      await this.db.kv.put({ key: 'meta', value: { savedAt: new Date().toISOString() } });
    });
  }

  async apply(changes: Change[]): Promise<void> {
    if (!changes.length) return;
    const names = [...new Set(changes.map((c) => c.table))];
    const tables = names.map((n) => (n === 'settings' ? this.db.kv : this.db.collection(n)));
    await this.db.transaction('rw', tables, async () => {
      for (const ch of changes) {
        if (ch.table === 'settings') {
          await this.db.kv.put({ key: 'settings', value: ch.after });
          continue;
        }
        const t = this.db.collection(ch.table);
        if (ch.after) await t.put(ch.after as { id: string });
        else await t.delete(ch.id);
      }
    });
  }

  async destroy(): Promise<void> {
    await this.db.delete();
  }

  close(): void {
    this.db.close();
  }
}

class MemoryPersistence implements Persistence {
  kind = 'memory' as const;
  private data: AppData | null = null;
  async load() {
    return this.data ? structuredClone(this.data) : null;
  }
  async saveAll(data: AppData) {
    this.data = structuredClone(data);
  }
  async apply(changes: Change[]) {
    if (!this.data) return;
    for (const ch of changes) {
      if (ch.table === 'settings') {
        this.data.settings = structuredClone(ch.after as Settings);
        continue;
      }
      const list = this.data[ch.table] as { id: string }[];
      const idx = list.findIndex((x) => x.id === ch.id);
      if (ch.after) {
        if (idx >= 0) list[idx] = structuredClone(ch.after as { id: string });
        else list.push(structuredClone(ch.after as { id: string }));
      } else if (idx >= 0) list.splice(idx, 1);
    }
  }
  async destroy() {
    this.data = null;
  }
  close() {}
}

/** Öffnet die lokale Datenbank. Fällt auf einen flüchtigen Speicher zurück, wenn IndexedDB nicht verfügbar ist. */
export async function openPersistence(mode: Mode): Promise<Persistence> {
  if (typeof indexedDB === 'undefined') return new MemoryPersistence();
  try {
    const db = new SchoolDB(DB_NAMES[mode]);
    await db.open();
    return new IndexedDbPersistence(db);
  } catch (err) {
    console.warn('IndexedDB nicht verfügbar – Daten werden nur im Arbeitsspeicher gehalten.', err);
    return new MemoryPersistence();
  }
}

export async function deleteDatabase(mode: Mode): Promise<void> {
  try {
    await Dexie.delete(DB_NAMES[mode]);
  } catch {
    /* ignorieren */
  }
}

/** Bittet den Browser, die Daten nicht automatisch zu löschen (sofern unterstützt). */
export async function requestPersistentStorage(): Promise<boolean | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) return null;
    if (await navigator.storage.persisted?.()) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}
