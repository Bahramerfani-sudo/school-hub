import { create } from 'zustand';
import { toast } from '../data/toasts';

interface PwaState {
  needRefresh: boolean;
  update: (() => Promise<void>) | null;
}

export const usePwa = create<PwaState>(() => ({ needRefresh: false, update: null }));

/** Registriert den Service Worker (nur im Produktionsbuild) – auch schon während des Onboardings. */
export function registerPwa() {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  import('virtual:pwa-register')
    .then(({ registerSW }) => {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh: () => usePwa.setState({ needRefresh: true }),
        onOfflineReady: () => toast({ tone: 'success', title: 'Offline bereit', description: 'School Hub funktioniert jetzt auch ohne Internet.' }),
        onRegisterError: (e: unknown) => console.warn('Service Worker konnte nicht registriert werden', e),
      });
      usePwa.setState({ update: () => updateSW(true) });
    })
    .catch(() => undefined);
}
