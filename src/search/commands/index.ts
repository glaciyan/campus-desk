import { commandPill, input, normalize, pill, text, type Pill, type Token } from '../tokens';
import type { Command } from '../types';
import { moveCommand } from './move';
import { paramFor, readSlots, nextParam } from './slots';
import { backlogCommand, doingCommand, doneCommand, reopenCommand } from './status';
import { focusCommand } from './focus';
import { noteCommand } from './note';
import { notesCommand } from './notes';
import { taskCommand } from './task';
import { timerCommand } from './timer';

/** Commands with arguments. Plain commands (views, theme, lock) are rows in sources/commands.tsx. */
export const COMMANDS: Command[] = [
  taskCommand,
  doneCommand,
  doingCommand,
  reopenCommand,
  backlogCommand,
  moveCommand,
  noteCommand,
  notesCommand,
  timerCommand,
  focusCommand,
];

const BY_ALIAS = new Map(COMMANDS.flatMap((c) => c.aliases.map((a) => [a, c] as const)));
const BY_ID = new Map(COMMANDS.map((c) => [c.id, c]));

export const commandById = (id: string) => BY_ID.get(id) ?? null;

/** A course pill at the very start scopes the query; it and what follows. */
export function scopeOf(tokens: Token[]): { scope: Pill | null; rest: number } {
  const first = tokens[0];
  return first?.type === 'pill' && first.pill.kind === 'course' ? { scope: first.pill, rest: 1 } : { scope: null, rest: 0 };
}

const blank = (t: Token | undefined) => t?.type === 'text' && !t.text.trim();

/** Index of the command pill (first thing after the scope), or -1. */
export function findCommand(tokens: Token[]): number {
  let i = scopeOf(tokens).rest;
  while (blank(tokens[i])) i++;
  const t = tokens[i];
  return t?.type === 'pill' && t.pill.kind === 'command' && BY_ID.has(t.pill.id) ? i : -1;
}

const commandAt = (tokens: Token[], at: number) => (at >= 0 ? commandById((tokens[at] as { pill: Pill }).pill.id) : null);

/**
 * Applied to every change of the query: typing an alias followed by a space or
 * comma at the start (`task `, `done `, `move,`) turns the word into the
 * command pill, and its slots are kept in shape. Pasted text and help
 * examples go through it too.
 */
export function autoPill(tokens: Token[]): Token[] {
  return withSlots(commandFirst(tokens));
}

function commandFirst(tokens: Token[]): Token[] {
  if (findCommand(tokens) >= 0) return tokens;
  const { rest } = scopeOf(tokens);
  const t = tokens[rest];
  if (t?.type !== 'text') return tokens;
  const m = /^\s*([a-zäöüß]+)[\s,]/i.exec(t.text);
  const command = m && BY_ALIAS.get(m[1].toLowerCase());
  if (!m || !command) return tokens;
  return normalize([
    ...tokens.slice(0, rest),
    text(rest > 0 ? ' ' : ''),
    pill(commandPill(command.id, m[1].toLowerCase())),
    text(` ${t.text.slice(m[0].length).trimStart()}`),
    ...tokens.slice(rest + 1),
  ]);
}

/**
 * After a command: its argument pills, then the open slot (an input token)
 * for the first unfilled parameter, if any. Text typed outside the slot
 * (pasted, or after clicking past the box) moves into it.
 */
function withSlots(tokens: Token[]): Token[] {
  const at = findCommand(tokens);
  const command = commandAt(tokens, at);
  if (!command) return tokens;
  const after = tokens.slice(at + 1);
  const pills = after.filter((t) => t.type === 'pill');
  const stray = after
    .filter((t) => t.type === 'text')
    .map((t) => (t as { text: string }).text)
    .join('');
  let open = after.find((t) => t.type === 'input') ?? null;
  if (!open) {
    const filled = new Set(Object.keys(readSlots(tokens, at, command.params).pills));
    const next = nextParam(command.params, filled);
    if (next) open = input(next.name, next.placeholder);
  }
  if (open && stray.trim()) open = { ...open, text: `${open.text}${open.text ? stray : stray.trimStart()}` };
  const out = [...tokens.slice(0, at + 1), ...pills, ...(open ? [open] : [])];
  // Without a slot to put it in, stray text stays (and is ignored).
  return open || !stray.trim() ? out : normalize([...out, text(stray)]);
}

/**
 * Backspace with the caret at the very end, where it would remove a pill or
 * an empty slot: the previous pill opens as a slot again (text, course, date,
 * task), a command turns back into its word, a scope pill goes. Null leaves
 * it to the browser (deleting a character).
 */
export function backspaceAtEnd(tokens: Token[]): Token[] | null {
  const last = tokens[tokens.length - 1];
  if (!last || last.type === 'text') return null;
  if (last.type === 'input') {
    if (last.text) return null;
    return reopen(tokens.slice(0, -2), tokens[tokens.length - 2]);
  }
  return reopen(tokens.slice(0, -1), last);
}

function reopen(base: Token[], t: Token | undefined): Token[] {
  if (!t) return base;
  if (t.type !== 'pill') return [...base, t];
  if (t.pill.kind === 'command') return normalize([...base, text(t.pill.label)]);
  const command = commandAt(base, findCommand(base));
  const param = command && paramFor(command.params, t.pill, new Set());
  return param ? [...base, input(param.name, param.placeholder, t.pill.label)] : base;
}
