import { create } from 'zustand';
import { uid } from '../lib/id';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: string;
  tone: ToastTone;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
  duration?: number;
  /** Die Aktion macht die jeweils letzte Änderung rückgängig. */
  undo?: boolean;
}

interface ToastState {
  items: ToastItem[];
  push: (t: Omit<ToastItem, 'id'>) => string;
  dismiss: (id: string) => void;
  /** Entfernt „Rückgängig“ aus älteren Meldungen – sie würden sonst eine andere Änderung zurücknehmen. */
  clearUndo: () => void;
}

export const useToasts = create<ToastState>((set, get) => ({
  items: [],
  push(t) {
    const id = uid('t');
    const item: ToastItem = { duration: t.action ? 6000 : 3200, ...t, id };
    if (item.undo) get().clearUndo();
    set({ items: [...get().items.slice(-3), item] });
    if (item.duration && item.duration > 0) setTimeout(() => get().dismiss(id), item.duration);
    return id;
  },
  dismiss(id) {
    set({ items: get().items.filter((x) => x.id !== id) });
  },
  clearUndo() {
    if (!get().items.some((x) => x.undo)) return;
    set({ items: get().items.map((x) => (x.undo ? { ...x, undo: false, action: undefined } : x)) });
  },
}));

export function toast(t: Omit<ToastItem, 'id'>): string {
  return useToasts.getState().push(t);
}
