import { ASSESSMENT_LABEL, CARD_CATEGORY_LABEL, EXAM_TYPE_LABEL } from './constants';
import { formatDate } from './dates';
import type { AppData } from './types';

export type SearchKind = 'page' | 'action' | 'subject' | 'grade' | 'homework' | 'exam' | 'event' | 'card' | 'rule' | 'goal' | 'joker';

export interface SearchItem {
  id: string;
  kind: SearchKind;
  title: string;
  subtitle?: string;
  keywords?: string;
  to?: string;
  action?: string;
}

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

export function buildDataIndex(data: AppData): SearchItem[] {
  const subj = new Map(data.subjects.map((s) => [s.id, s.name]));
  const items: SearchItem[] = [];
  for (const s of data.subjects.filter((x) => !x.archived)) {
    items.push({ id: `subject-${s.id}`, kind: 'subject', title: s.name, subtitle: s.graded ? 'Fach' : 'Unterrichtsbereich', keywords: s.short, to: s.graded ? `/noten/fach/${s.id}` : '/stundenplan' });
  }
  for (const g of data.grades) {
    items.push({
      id: `grade-${g.id}`,
      kind: 'grade',
      title: `${g.raw} · ${g.title || ASSESSMENT_LABEL[g.type]}`,
      subtitle: `${subj.get(g.subjectId) ?? ''} · ${formatDate(g.date)}`,
      keywords: `${g.topic ?? ''} ${g.note ?? ''} ${ASSESSMENT_LABEL[g.type]}`,
      to: `/noten/fach/${g.subjectId}`,
    });
  }
  for (const h of data.homework) {
    items.push({ id: `hw-${h.id}`, kind: 'homework', title: h.title, subtitle: `${subj.get(h.subjectId) ?? ''} · fällig ${formatDate(h.dueDate)}`, keywords: `${h.description ?? ''} ${h.note ?? ''}`, to: `/hausaufgaben?id=${h.id}` });
  }
  for (const e of data.exams) {
    items.push({ id: `exam-${e.id}`, kind: 'exam', title: e.title, subtitle: `${EXAM_TYPE_LABEL[e.type]} · ${subj.get(e.subjectId) ?? ''} · ${formatDate(e.date)}`, keywords: `${e.topic ?? ''} ${e.material ?? ''}`, to: `/pruefungen?id=${e.id}` });
  }
  for (const ev of data.events) {
    items.push({ id: `event-${ev.id}`, kind: 'event', title: ev.title, subtitle: `Termin · ${formatDate(ev.date)}`, keywords: ev.note ?? '', to: `/kalender?date=${ev.date}` });
  }
  for (const c of data.cards) {
    items.push({ id: `card-${c.id}`, kind: 'card', title: c.reason, subtitle: `Gelbe Karte · ${formatDate(c.date)}`, keywords: `${CARD_CATEGORY_LABEL[c.category]} ${c.teacher ?? ''} ${c.description ?? ''}`, to: '/karten' });
  }
  for (const r of data.rules) items.push({ id: `rule-${r.id}`, kind: 'rule', title: r.text, subtitle: r.official ? 'Schulregel' : 'Eigene Regel', to: '/regeln' });
  for (const g of data.goals.filter((x) => !x.archived)) items.push({ id: `goal-${g.id}`, kind: 'goal', title: g.title, subtitle: 'Ziel', to: '/ziele' });
  for (const j of data.jokers) items.push({ id: `joker-${j.id}`, kind: 'joker', title: j.title, subtitle: `Joker · ${subj.get(j.subjectId) ?? ''}`, to: '/joker' });
  return items;
}

/** Einfache, schnelle Suche mit Umlaut-Normalisierung und Wort-Präfix-Gewichtung. */
export function searchItems(query: string, items: SearchItem[], limit = 30): SearchItem[] {
  const q = normalize(query.trim());
  if (!q) return items.slice(0, limit);
  const tokens = q.split(/\s+/).filter(Boolean);
  const scored: { item: SearchItem; score: number }[] = [];
  for (const item of items) {
    const title = normalize(item.title);
    const hay = `${title} ${normalize(item.subtitle ?? '')} ${normalize(item.keywords ?? '')}`;
    let score = 0;
    let ok = true;
    for (const t of tokens) {
      const idx = hay.indexOf(t);
      if (idx === -1) {
        ok = false;
        break;
      }
      const inTitle = title.indexOf(t);
      score += inTitle === 0 ? 30 : inTitle > 0 ? (/[\s·(]/.test(title[inTitle - 1]) ? 18 : 10) : 4;
    }
    if (!ok) continue;
    if (item.kind === 'page' || item.kind === 'action') score += 6;
    scored.push({ item, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.item);
}
