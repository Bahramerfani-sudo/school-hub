import { buildExport, cardsCsv, gradesCsv } from '../domain/importExport';
import { nowIso, todayISO } from '../domain/dates';
import { selectTimeline } from '../data/derived';
import { useStore } from '../data/store';
import { updateSettings } from '../data/actions';
import { toast } from '../data/toasts';

export function downloadText(filename: string, text: string, mime: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function exportBackup() {
  const { data, mode } = useStore.getState();
  const file = buildExport(data, mode, nowIso());
  downloadText(`school-hub-${mode === 'demo' ? 'demo-' : ''}sicherung-${todayISO()}.json`, JSON.stringify(file, null, 2), 'application/json');
  if (mode === 'real') updateSettings((s) => ({ ...s, lastExportAt: nowIso() }));
  toast({ tone: 'success', title: 'Sicherung exportiert', description: 'Bewahre die Datei an einem sicheren Ort auf.' });
}

export function exportGradesCsv() {
  const { data } = useStore.getState();
  downloadText(`school-hub-noten-${todayISO()}.csv`, gradesCsv(data), 'text/csv;charset=utf-8');
  toast({ tone: 'success', title: 'Noten als CSV exportiert' });
}

export function exportCardsCsv() {
  const { data } = useStore.getState();
  const t = selectTimeline(data.cards, data.cardRemovals);
  downloadText(`school-hub-gelbe-karten-${todayISO()}.csv`, cardsCsv(data, t.removedBy), 'text/csv;charset=utf-8');
  toast({ tone: 'success', title: 'Gelbe Karten als CSV exportiert' });
}

export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result ?? ''));
    r.onerror = () => reject(r.error);
    r.readAsText(file, 'utf-8');
  });
}

/** Verkleinert ein Profilbild auf max. 256 px und liefert eine Data-URL (bleibt lokal). */
export function resizeImage(file: File, max = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d')?.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Bild konnte nicht gelesen werden.'));
    };
    img.src = url;
  });
}
