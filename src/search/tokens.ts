import type { Course, Task } from '../types';

/**
 * The query is a list of tokens: typed text, pills and input pills. A pill is
 * an object chosen from a suggestion (a command, course, task or date)
 * or free text committed to a parameter; its identity is its position in the
 * list, never its text, so a title that also appears as typed text can't be
 * confused with it. An input pill is a command's free-text parameter being
 * typed: an editable box the caret sits in until Tab commits it.
 */

export type PillKind = 'command' | 'text' | 'course' | 'task' | 'date';

export interface Pill {
  kind: PillKind;
  /** Command id, parameter name (text), course id, task id or yyyy-mm-dd. */
  id: string;
  /** What the pill shows (and what Backspace turns a command or text pill back into). */
  label: string;
  color: string;
}

/** A free-text parameter being typed (`param` names it, `placeholder` shows while empty). */
export interface Input {
  type: 'input';
  param: string;
  placeholder: string;
  text: string;
}

export type Token = { type: 'text'; text: string } | { type: 'pill'; pill: Pill } | Input;

/** A range inside one text token. */
export interface Span {
  token: number;
  start: number;
  end: number;
}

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
/** "Wed 14 Oct" */
export const dateLabel = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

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

/** Everything as displayed (pills by label). */
export const displayText = (tokens: Token[]) => tokens.map((t) => (t.type === 'pill' ? t.pill.label : t.text)).join('');

export const signature = (tokens: Token[]) =>
  tokens
    .map((t) =>
      t.type === 'text' ? `t:${t.text}` : t.type === 'input' ? `i:${t.param}:${t.text}` : `p:${t.pill.kind}:${t.pill.id}:${t.pill.label}`
    )
    .join('\u0000');

/** The input token committed: replaced by a text pill with a space after it for what comes next. */
export function commitInput(tokens: Token[], index: number): Token[] {
  const t = tokens[index];
  if (t?.type !== 'input' || !t.text.trim()) return tokens;
  return normalize([...tokens.slice(0, index), pill(textPill(t.param, t.text.trim())), text(' '), ...tokens.slice(index + 1)]);
}

/** The typed text at the very end ('' when the query ends with a pill). */
export function trailingText(tokens: Token[]): string {
  const last = tokens[tokens.length - 1];
  return last?.type === 'text' ? last.text : '';
}

/** True when `span` reaches the end of the query (the caret's usual place), so a ghost can complete it. */
export function spanAtEnd(tokens: Token[], span: Span): boolean {
  const t = tokens[span.token];
  return span.token === tokens.length - 1 && t?.type === 'text' && span.end === t.text.length;
}

/** `span` replaced by the pill, with a space after it for what comes next. */
export function replaceSpan(tokens: Token[], span: Span, p: Pill): Token[] {
  const t = tokens[span.token];
  if (t?.type !== 'text') return appendPill(tokens, p);
  const after = t.text.slice(span.end).replace(/^\s*/, ' ');
  return normalize([
    ...tokens.slice(0, span.token),
    text(t.text.slice(0, span.start)),
    pill(p),
    text(after),
    ...tokens.slice(span.token + 1),
  ]);
}

/** The pill added at the end, separated by a space from typed text. */
export function appendPill(tokens: Token[], p: Pill): Token[] {
  const last = trailingText(tokens);
  const sep = tokens.length > 0 && last && !/\s$/.test(last) ? ' ' : '';
  return normalize([...tokens, text(sep), pill(p), text(' ')]);
}

/** Words (no spaces or commas) of one text token, with offsets. */
export function wordsOf(tokens: Token[], index: number, from = 0): { text: string; span: Span }[] {
  const t = tokens[index];
  if (t?.type !== 'text') return [];
  const out: { text: string; span: Span }[] = [];
  const re = /[^\s,]+/g;
  re.lastIndex = from;
  for (let m = re.exec(t.text); m; m = re.exec(t.text)) {
    out.push({ text: m[0], span: { token: index, start: m.index, end: m.index + m[0].length } });
  }
  return out;
}

/** The text of a span. */
export const spanText = (tokens: Token[], span: Span) => {
  const t = tokens[span.token];
  return t?.type === 'text' ? t.text.slice(span.start, span.end) : '';
};
