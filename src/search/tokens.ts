import { locale } from '../i18n';
import type { Course, Task } from '../types';
import { fromISO } from '../lib/dateParse';

/**
 * The query is a list of tokens: typed text, pills and input pills. A pill is
 * an object chosen from a suggestion (a command, course, task or date)
 * or free text committed to a parameter; its identity is its position in the
 * list, never its text, so a title that also appears as typed text can't be
 * confused with it. An input pill is a command's free-text parameter being
 * typed: an editable box the caret sits in until Tab commits it.
 */

type PillKind = 'command' | 'text' | 'course' | 'task' | 'date';

export interface Pill {
  kind: PillKind;
  /** Command id, parameter name (text), course id, task id or yyyy-mm-dd. */
  id: string;
  /** What the pill shows (and what Backspace turns a command or text pill back into). */
  label: string;
  color: string;
}

/** A free-text parameter being typed (`param` names it, `placeholder` shows while empty). */
interface Input {
  type: 'input';
  param: string;
  placeholder: string;
  text: string;
}

export type Token = { type: 'text'; text: string } | { type: 'pill'; pill: Pill } | Input;

export const text = (t: string): Token => ({ type: 'text', text: t });
export const pill = (p: Pill): Token => ({ type: 'pill', pill: p });
export const input = (param: string, placeholder: string, value = ''): Input => ({ type: 'input', param, placeholder, text: value });

export const commandPill = (id: string, label: string): Pill => ({ kind: 'command', id, label, color: 'var(--accent)' });
/** Free text committed to a command parameter (a task title) with Tab. */
export const textPill = (param: string, value: string): Pill => ({ kind: 'text', id: param, label: value, color: 'var(--text)' });
export const coursePill = (c: Course): Pill => ({ kind: 'course', id: c.id, label: c.name, color: c.color });
export const taskPill = (t: Task, courseColor?: string): Pill => ({
  kind: 'task',
  id: t.id,
  label: t.title,
  color: courseColor ?? 'var(--accent)',
});
export const datePill = (iso: string): Pill => ({ kind: 'date', id: iso, label: dateLabel(iso), color: 'var(--faint)' });
/** "Wed 14 Oct" ("Mi., 14. Okt." in German); dateCandidates reads both back. */
export const dateLabel = (iso: string) =>
  fromISO(iso).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });

/** Adjacent text merged, empty text dropped (inputs stay, even empty). */
export function normalize(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (const t of tokens) {
    if (t.type === 'text') {
      if (!t.text) continue;
      const last = out[out.length - 1];
      if (last?.type === 'text') out[out.length - 1] = text(last.text + t.text);
      else out.push(t);
    } else out.push(t);
  }
  return out;
}

export const signature = (tokens: Token[]) =>
  tokens
    .map((t) =>
      t.type === 'text' ? `t:${t.text}` : t.type === 'input' ? `i:${t.param}:${t.text}` : `p:${t.pill.kind}:${t.pill.id}:${t.pill.label}`
    )
    .join('\u0000');

