import { STATUS_LABELS, type Status } from '../types';
import { parseDateAt, toLocalISO } from '../lib/dateParse';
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

const DATE_WORDS = ['today', 'tomorrow', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

/** Ghosts that complete the word being typed at the end of `query` to a date chip ("fri" -> "Fri 16 Oct"). */
export function dateGhosts(query: string): Ghost[] {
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
