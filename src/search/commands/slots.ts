import { inText, t, type MessageKey } from '../../i18n';
import type { Task } from '../../types';
import {
  courseCandidates,
  dateCandidates,
  datePicks,
  durationCandidates,
  ghostRest,
  parseDuration,
  taskCandidates,
  type Candidate,
} from '../args';
import { input, pill, textPill, type Pill, type Token } from '../tokens';
import type { CommandResult, HintPart, Param, SearchContext, SearchGroup, SearchItem } from '../types';

/**
 * Commands take their arguments as slots: the command pill, then one pill per
 * filled parameter, then the open slot as an input pill (the caret sits in
 * it). Tab commits the open slot and opens the next one; Enter runs at once,
 * resolving the open slot's text to its top suggestion — exactly what the
 * preview row shows.
 */

interface Slots {
  /** Committed values by parameter name (a scope pill fills the course parameter). */
  pills: Record<string, Pill>;
  /** The open slot, if any. */
  input: { index: number; param: Param; text: string } | null;
}

/**
 * A parameter whose `placeholder` is read when shown, so it follows the UI
 * language. `name` is its identity and never changes.
 */
export function makeParam(name: string, kind: Param['kind'], placeholder: MessageKey, optional = false): Param {
  return {
    name,
    kind,
    get placeholder() {
      return t(placeholder);
    },
    optional,
  };
}

/** The parameter a pill fills, among those not filled yet. */
export function paramFor(params: Param[], p: Pill, filled: Set<string>): Param | null {
  return (
    params.find(
      (param) =>
        !filled.has(param.name) &&
        (p.kind === 'text' ? p.id === param.name : param.kind === p.kind || (param.kind === 'when' && p.kind === 'date'))
    ) ?? null
  );
}

export function readSlots(tokens: Token[], at: number, params: Param[]): Slots {
  const pills: Record<string, Pill> = {};
  let open: Slots['input'] = null;
  const first = tokens[0];
  if (at > 0 && first?.type === 'pill' && first.pill.kind === 'course') {
    const course = params.find((p) => p.kind === 'course');
    if (course) pills[course.name] = first.pill;
  }
  for (let i = at + 1; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type === 'pill') {
      const param = paramFor(params, t.pill, new Set(Object.keys(pills)));
      if (param) pills[param.name] = t.pill;
    } else if (t.type === 'input' && !open) {
      const param = params.find((p) => p.name === t.param);
      if (param) open = { index: i, param, text: t.text };
    }
  }
  return { pills, input: open };
}

/** The first unfilled parameter after `from` (wrapping around), or null. */
export function nextParam(params: Param[], filled: Set<string>, from?: Param): Param | null {
  const start = from ? params.indexOf(from) + 1 : 0;
  const order = [...params.slice(start), ...params.slice(0, start)];
  return order.find((p) => !filled.has(p.name) && p !== from) ?? null;
}

/** What the open slot's text can mean, best first. */
function candidatesFor(param: Param, value: string, ctx: SearchContext, accept: (t: Task) => boolean = () => true): Candidate[] {
  const typed = value.trim();
  switch (param.kind) {
    case 'text':
      return typed ? [{ pill: textPill(param.name, typed), completion: '' }] : [];
    case 'course':
      return courseCandidates(ctx.courses, typed, typed ? 4 : 6);
    case 'date':
      return typed ? dateCandidates(typed) : datePicks();
    case 'when': {
      const rest = typed.replace(/^(?:to|on|until|auf|am|bis)\s+/i, '');
      if (parseDuration(rest) !== null) return [{ pill: textPill(param.name, rest.replace(/^(by|um)\s+/i, '$1 ')), completion: '' }];
      return rest ? dateCandidates(rest.replace(/^(?:by|um)\s+/i, '')) : datePicks();
    }
    case 'duration':
      return durationCandidates(param.name, typed);
    case 'task':
      return taskCandidates(ctx.tasks, typed, ctx.courseById, accept, typed ? 5 : 6).map((m) => m.candidate);
  }
}

/** The open slot replaced by `p`, and the next unfilled slot opened. */
export function commit(tokens: Token[], params: Param[], slots: Slots, p: Pill): Token[] {
  if (!slots.input) return tokens;
  const filled = new Set([...Object.keys(slots.pills), slots.input.param.name]);
  const next = nextParam(params, filled, slots.input.param);
  const out = [...tokens.slice(0, slots.input.index), pill(p), ...tokens.slice(slots.input.index + 1)];
  return next ? [...out, input(next.name, next.placeholder)] : out;
}

/** An empty optional slot traded for the next unfilled one (undefined if there is none). */
function skip(tokens: Token[], params: Param[], slots: Slots): Token[] | undefined {
  if (!slots.input) return undefined;
  const next = nextParam(params, new Set(Object.keys(slots.pills)), slots.input.param);
  if (!next) return undefined;
  return [...tokens.slice(0, slots.input.index), input(next.name, next.placeholder), ...tokens.slice(slots.input.index + 1)];
}

export type Values = (name: string) => Pill | null;

interface SlotSpec {
  params: Param[];
  /** Group heading of the preview row. */
  title: string;
  accept?: (t: Task) => boolean;
  /**
   * The preview row for these values, or null when there is nothing to show
   * yet. Its onSelect is only used when every required value is there and
   * `problem` is ''.
   */
  preview: (get: Values, problem: string) => SearchItem | null;
  /** How a suggestion for `param` looks (icon, title, subtitle). */
  suggestion: (c: Candidate, param: Param, ctx: SearchContext) => Pick<SearchItem, 'icon' | 'title'> & Partial<SearchItem>;
  /** Heading of the suggestion group; `others` when the preview above already shows the top match. */
  suggestionTitle?: (param: Param, others: boolean) => string;
  /** The top suggestion is the preview itself (a task): list only the others while typing. */
  dedupeTop?: boolean;
}

/** Builds a command's rows and hint from its slots. */
export function runSlots(ctx: SearchContext, at: number, spec: SlotSpec): CommandResult {
  const { tokens } = ctx;
  const { params } = spec;
  const slots = readSlots(tokens, at, params);
  const open = slots.input;
  const typed = !!open?.text.trim();
  const candidates = open ? candidatesFor(open.param, open.text, ctx, spec.accept) : [];

  // The open slot counts with a chosen suggestion, or with its top one once something is typed (never when empty).
  const values =
    (override?: Candidate): Values =>
    (name) =>
      slots.pills[name] ?? (open?.param.name === name && (override || typed) ? (override ?? candidates[0])?.pill ?? null : null);
  const problem = open && typed && candidates.length === 0 ? t('param.noMatch', { param: inText(open.param.placeholder), text: open.text.trim() }) : '';
  const ready = (get: Values) => !problem && params.every((p) => p.optional || get(p.name));
  const runnable = (get: Values) => {
    const item = spec.preview(get, problem);
    return item && ready(get) ? item.onSelect : undefined;
  };

  const groups: SearchGroup[] = [];
  const run = spec.preview(values(), problem);
  if (run) {
    const canRun = ready(values());
    Object.assign(run, { onSelect: canRun ? run.onSelect : undefined, disabled: !canRun });
    if (open && candidates[0] && (typed || open.param.kind === 'text')) {
      // Tab on the preview commits what the open slot resolves to.
      run.fill = commit(tokens, params, slots, candidates[0].pill);
      run.ghost = ghostRest(open.text.trim(), candidates[0].completion);
      run.tabLabel = t('search.next');
    } else if (open && !typed && open.param.optional) {
      run.fill = skip(tokens, params, slots);
      run.tabLabel = t('search.skip');
    }
    groups.push({ id: 'run', title: spec.title, items: [run] });
  }

  if (open && open.param.kind !== 'text') {
    const listed = spec.dedupeTop && typed && run ? candidates.slice(1) : candidates;
    const items = listed.map((c, i): SearchItem => {
      const onSelect = run && ready(values()) ? runnable(values(c)) : undefined;
      const look = spec.suggestion(c, open.param, ctx);
      return {
        key: `${c.pill.kind}-${c.pill.id}`,
        score: listed.length - i,
        enterLabel: onSelect ? run?.enterLabel : t('enter.choose'),
        ...look,
        onSelect,
        fill: commit(tokens, params, slots, c.pill),
        // Enter runs with this candidate, but a click picks it as a pill so the bar stays editable.
        clickFills: true,
        ghost: ghostRest(open.text.trim(), c.completion),
        tabLabel: t('search.choose'),
      };
    });
    if (items.length) {
      const title = spec.suggestionTitle?.(open.param, typed && !!run) ?? open.param.placeholder.replace(/^./, (ch) => ch.toUpperCase());
      groups.push({ id: `slot-${open.param.name}`, title, items });
    }
  }

  const filled = new Set(Object.keys(slots.pills));
  const hint: HintPart[] = params
    .filter((p) => !filled.has(p.name) && p !== open?.param)
    .map((p) => ({ label: inText(p.placeholder), optional: p.optional }));
  return { groups, hint };
}
