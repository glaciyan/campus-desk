import { STATUS_LABELS, type Status } from '../types';
import { parseDateAt, relativeUnits, toLocalISO } from '../lib/dateParse';
import type { Ghost, InlinePin } from './types';

/**
 * Inline chips: pieces of the query that stand for an object. A chip's `title`
 * is the text it occupies in the query, so the query stays a plain string and
 * parsers only have to know which titles to take out and what they meant.
 */

export const dateChip = (iso: string): InlinePin => ({
  kind: 'date',
  id: iso,
  title: new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
  color: 'var(--faint)',
});

export const statusChip = (status: Status): InlinePin => ({
  kind: 'status',
  id: status,
  title: STATUS_LABELS[status],
  color: `var(--status-${status})`,
});

export const STATUSES: Status[] = ['todo', 'in_progress', 'done', 'old'];

/** Where each chip sits in `query` (chips whose text is gone are dropped), in text order. */
export function chipRanges(query: string, chips: InlinePin[]): { chip: InlinePin; start: number; end: number }[] {
  const found: { chip: InlinePin; start: number; end: number }[] = [];
  for (const chip of chips) {
    const start = query.indexOf(chip.title);
    if (start < 0) continue;
    const end = start + chip.title.length;
    if (found.some((f) => start < f.end && end > f.start)) continue;
    found.push({ chip, start, end });
  }
  return found.sort((a, b) => a.start - b.start);
}

export const validChips = (query: string, chips: InlinePin[]): InlinePin[] =>
  chipRanges(query, chips).map((r) => r.chip);

/** `text` without the titles of the given chips (replaced by a space). */
export function stripChips(text: string, chips: InlinePin[]): string {
  let out = text;
  for (const chip of chips) {
    const at = out.indexOf(chip.title);
    if (at >= 0) out = `${out.slice(0, at)} ${out.slice(at + chip.title.length)}`;
  }
  return out;
}

export const findChip = (chips: InlinePin[], kind: InlinePin['kind']) => chips.find((c) => c.kind === kind) ?? null;

/** A relative date still being typed at the end of `text` ("in 3", "in 3 da"); its text, or null. */
export function partialDate(text: string): string | null {
  const rel = /(?:^|[\s,])(in\s+\d+(?:\s+[a-zäöüß]*)?)$/i.exec(text);
  if (rel) return rel[1];
  // "next we" / "this fr": only when the fragment can still become a weekday or "week".
  const dir = /(?:^|[\s,])((?:next|this)\s+([a-z]+))$/i.exec(text);
  const frag = dir?.[2].toLowerCase();
  return dir && frag && [...WEEKDAY_NAMES, 'week'].some((d) => d.startsWith(frag)) ? dir[1] : null;
}

/**
 * What the end of the quick-add tail can only be. Once the user is mid-date the
 * object is known, so other sources (courses, statuses) must stay out of it.
 */
export const typingKind = (query: string): 'date' | 'any' => (partialDate(query) ? 'date' : 'any');

const WEEKDAY_NAMES = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const DATE_WORDS = ['today', 'tomorrow', ...WEEKDAY_NAMES];

/** Ghosts that complete the word being typed at the end of `query` to a date chip ("fri" -> "Fri 16 Oct"). */
export function dateGhosts(query: string): Ghost[] {
  // "in 3 da" -> "in 3 days", "in 2 we" -> "in 2 weeks"
  const rel = /(?:^|[\s,])(in\s+(\d+)(?:\s+([a-z]*))?)$/i.exec(query);
  if (rel) {
    const typed = (rel[3] ?? '').toLowerCase();
    const base = query.slice(0, query.length - rel[1].length);
    const out: Ghost[] = [];
    for (const unit of relativeUnits(Number(rel[2]))) {
      const hit = parseDateAt(['in', rel[2], unit], 0);
      if (!hit || !unit.startsWith(typed)) continue;
      const chip = dateChip(hit.date);
      out.push({ text: `${base}in ${rel[2]} ${unit}`, insert: base + chip.title, inline: chip });
    }
    return out;
  }
  const dir = /(?:^|[\s,])((next|this)\s+([a-z]+))$/i.exec(query);
  if (dir) {
    const out: Ghost[] = [];
    const base = query.slice(0, query.length - dir[1].length);
    for (const word of [...WEEKDAY_NAMES, 'week']) {
      if (word.length <= dir[3].length || !word.startsWith(dir[3].toLowerCase())) continue;
      const hit = parseDateAt([dir[2], word], 0);
      if (!hit) continue;
      const chip = dateChip(hit.date);
      out.push({ text: `${base}${dir[2]} ${word}`, insert: base + chip.title, inline: chip });
    }
    return out;
  }
  const frag = query.split(/[\s,]+/).pop() ?? '';
  if (!frag) return [];
  const out: Ghost[] = [];
  for (const word of DATE_WORDS) {
    if (word.length <= frag.length || !word.startsWith(frag.toLowerCase())) continue;
    const hit = parseDateAt([word], 0);
    if (!hit) continue;
    const chip = dateChip(hit.date);
    const base = query.slice(0, query.length - frag.length);
    out.push({ text: base + word, insert: base + chip.title, inline: chip });
  }
  return out;
}

/** Ghosts that complete a status word ("do" -> "Doing Today") to a status chip. */
export function statusGhosts(query: string): Ghost[] {
  const frag = query.split(/[\s,]+/).pop() ?? '';
  if (!frag) return [];
  const base = query.slice(0, query.length - frag.length);
  return STATUSES.filter((s) => {
    const label = STATUS_LABELS[s];
    return label.length > frag.length && label.toLowerCase().startsWith(frag.toLowerCase());
  }).map((s) => ({ text: base + STATUS_LABELS[s], inline: statusChip(s) }));
}

export { toLocalISO };
