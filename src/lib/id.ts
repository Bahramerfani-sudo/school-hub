/** Eindeutige IDs – crypto.randomUUID, falls verfügbar (sicherer Kontext), sonst Fallback. */
export function uid(prefix = ''): string {
  let core: string;
  try {
    core = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : '';
  } catch {
    core = '';
  }
  if (!core) core = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`;
  return prefix ? `${prefix}-${core}` : core;
}
