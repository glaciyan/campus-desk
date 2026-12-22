/**
 * The note editor's live-styled Markdown (CodeMirror 6, docs/adr/0001): syntax
 * markers show only on the cursor's line. Shared with the search previews; the
 * classes it sets (`nx-*`) are styled in index.css.
 */
import { Annotation, EditorSelection, EditorState, StateEffect, StateField, Transaction, type ChangeDesc, type Extension, type Range, type StateCommand, type Text } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  drawSelection,
  keymap,
  placeholder,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab, isolateHistory } from '@codemirror/commands';
import { markdownKeymap, markdownLanguage } from '@codemirror/lang-markdown';
import { HighlightStyle, indentUnit, syntaxHighlighting, syntaxTree } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { t } from '../../i18n';
import { bestHit, findHits } from '../../search/match';
import { WRAP_MARKERS, wrapSpan } from '../../lib/wrapSelection';

type SyntaxNode = ReturnType<typeof syntaxTree>['topNode'];

const highlight = HighlightStyle.define([
  { tag: tags.heading1, class: 'nx-h1' },
  { tag: tags.heading2, class: 'nx-h2' },
  { tag: tags.heading3, class: 'nx-h3' },
  { tag: [tags.heading4, tags.heading5, tags.heading6], class: 'nx-h3' },
  { tag: tags.strong, class: 'nx-strong' },
  { tag: tags.emphasis, class: 'nx-em' },
  { tag: tags.strikethrough, class: 'nx-strike' },
  { tag: tags.monospace, class: 'nx-code' },
  { tag: tags.url, class: 'nx-url' },
  { tag: tags.quote, class: 'nx-quote-text' },
  { tag: tags.processingInstruction, class: 'nx-mark' },
  { tag: tags.contentSeparator, class: 'nx-mark' },
]);

/** Ticks or unticks the task marker (`[ ]`) starting at `pos`. */
function toggleTask(view: EditorView, pos: number): boolean {
  const marker = view.state.sliceDoc(pos, pos + 3);
  if (!/^\[[ xX]\]$/.test(marker)) return false;
  view.dispatch({ changes: { from: pos + 1, to: pos + 2, insert: marker[1] === ' ' ? 'x' : ' ' } });
  return true;
}

class CheckboxWidget extends WidgetType {
  constructor(readonly checked: boolean) {
    super();
  }
  eq(other: CheckboxWidget) {
    return other.checked === this.checked;
  }
  toDOM(view: EditorView) {
    const box = document.createElement('span');
    box.setAttribute('role', 'checkbox');
    this.show(box);
    if (!view.state.facet(EditorView.editable)) return box;
    box.setAttribute('aria-label', t('notes.toggleTask'));
    box.setAttribute('aria-keyshortcuts', 'Control+Enter');
    box.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault(); // leaves the cursor where it is
      toggleTask(view, view.posAtDOM(box));
    });
    return box;
  }
  /** The same element, so ticking it animates. */
  updateDOM(box: HTMLElement) {
    this.show(box);
    return true;
  }
  private show(box: HTMLElement) {
    box.className = `nx-check${this.checked ? ' nx-check--on' : ''}`;
    box.setAttribute('aria-checked', String(this.checked));
  }
  ignoreEvent() {
    return false;
  }
}

class BulletWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const dot = document.createElement('span');
    dot.className = 'nx-bullet';
    dot.textContent = '•';
    return dot;
  }
}

const hidden = Decoration.replace({});
const dimMark = Decoration.mark({ class: 'nx-mark' });
const href = Decoration.mark({ class: 'nx-href' });
const openHref = Decoration.mark({ class: 'nx-href nx-href--open' });
const linkText = Decoration.mark({ class: 'nx-link' });
const line = (cls: string) => Decoration.line({ class: cls });

/**
 * A marker shown as text on the cursor's line, in the same box as what stands there off it
 * (#35), so the text after it stays put: `bullet` centres the marker where the bullet is drawn,
 * `task` fits `- [ ]` to the checkbox's box (a wider one reaches left), `hash` and `quote` move a
 * hidden marker (`# `, `> `) into the margin, as far as there is room (`--nx-room`). `width` is the
 * marker's own, in em of the body text.
 */
const markerBox = (kind: 'bullet' | 'task' | 'hash' | 'quote', width: string) =>
  Decoration.mark({ class: `nx-mark nx-marker--${kind}`, attributes: { style: `--nx-mark-w: ${width}` } });

/* ---------- hanging indent of list items ---------- */

/** Widths of text in the editor's font, measured on a canvas: at once, so they can go into decorations. */
class TextWidths {
  private readonly ctx = document.createElement('canvas').getContext('2d');
  private readonly widths = new Map<string, number>();
  private font = '';
  private size = 0;

  constructor(private readonly view: EditorView) {}

  /** Forgets every width, once a font has loaded. */
  reset() {
    this.font = '';
    this.size = 0;
    this.widths.clear();
  }

  /** The width of `text` drawn from the start of a line, a tab reaching the next tab stop. */
  of(text: string): number {
    const parts = text.split('\t');
    const stop = this.view.state.tabSize * this.measure(' ');
    let x = this.measure(parts[0]);
    for (const part of parts.slice(1)) x = (Math.floor(x / stop + 1e-6) + 1) * stop + this.measure(part);
    return x;
  }

  /** The same in em, as a CSS length: em of the element it lands in, so it scales with that element's font. */
  em(text: string): string {
    const px = this.of(text);
    return `${this.size > 0 ? (px / this.size).toFixed(4) : 0}em`;
  }

  private measure(text: string): number {
    if (!text || !this.ctx) return 0;
    if (!this.font) {
      const style = getComputedStyle(this.view.contentDOM);
      if (!style.fontFamily) return 0; // not in the page yet
      this.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      this.size = parseFloat(style.fontSize) || 0;
      this.ctx.font = this.font;
    }
    let width = this.widths.get(text);
    if (width === undefined) {
      width = this.ctx.measureText(text).width;
      this.widths.set(text, width);
    }
    return width;
  }
}

/** Keeps tabs in front of a list marker their full width: with the hanging indent, the line's tab stops count from its text. */
const ownTabStops = Decoration.mark({ class: 'nx-tabs' });
/** A line that starts with a marker, and its text after it: the only part that wraps (`.nx-lead`). */
const leadLine = Decoration.line({ class: 'nx-lead' });
const leadText = Decoration.mark({ class: 'nx-lead-text' });

/**
 * The box in front of a list item's text: a numbered marker as typed, or a bullet or checkbox,
 * which on the cursor's line shows its marker as text in a box of the same width (`markerBox`).
 */
type Marker = 'text' | 'bullet' | 'check';

/**
 * Wrapped lines of a list item start under its text, not at the left edge: `--nx-hang` is the
 * width of the text in front of it besides the marker's box, which CSS adds (`.nx-li`). The box
 * is the same with the cursor on the line or off it, so neither the text nor its wrapped lines move.
 */
function listIndent(doc: Text, widths: TextWidths, mark: SyntaxNode, task: SyntaxNode | null, marker: Marker, start: number): Range<Decoration>[] {
  const l = doc.lineAt(mark.from);
  const typed = doc.sliceString(l.from, mark.from);
  // A second marker on the line (`- - item`): the line is not the item's alone.
  if (!/^[ \t>]*$/.test(typed)) return [];
  const lead = typed.replace(/> ?/g, ''); // hidden, or in the margin
  const width = (from: number, to: number) => widths.of(doc.sliceString(from, Math.max(from, to)));
  const hang =
    marker === 'bullet'
      ? widths.of(lead) + width(mark.to, start)
      : marker === 'check' && task
        ? widths.of(lead) + width(task.to, start) // `- [ ]` is the checkbox's box
        : widths.of(lead + doc.sliceString(mark.from, start));
  const indent = Decoration.line({
    class: marker === 'text' ? 'nx-li' : `nx-li nx-li--${marker}`,
    attributes: { style: `--nx-hang: ${hang.toFixed(2)}px` },
  }).range(l.from);
  const decos = [indent];
  if (typed === lead && lead.includes('\t')) decos.push(ownTabStops.range(l.from, mark.from));
  return decos;
}

/** Lines the cursor/selection touches (only while focused): their markers show. */
function activeLines(view: EditorView, showActive: boolean): Set<number> {
  const active = new Set<number>();
  if (!showActive || !view.hasFocus) return active;
  for (const r of view.state.selection.ranges) {
    const a = view.state.doc.lineAt(r.from).number;
    const b = view.state.doc.lineAt(r.to).number;
    // A multi-line selection reveals nothing, or the text would shift mid-drag.
    if (a === b) active.add(a);
  }
  return active;
}

/** The address of a `[text](address)` link; null for bare brackets like `a[0]`, which stay text. */
function linkUrl(link: SyntaxNode | null | undefined): SyntaxNode | null {
  return link?.name === 'Link' ? link.getChild('URL') : null;
}

function build(view: EditorView, showActive: boolean, widths: TextWidths): DecorationSet {
  const { doc } = view.state;
  const decos: Range<Decoration>[] = [];
  const active = activeLines(view, showActive);
  const isActive = (pos: number) => active.has(doc.lineAt(pos).number);
  /** By line start: where the text after the line's leading markers begins, */
  const leads = new Map<number, number>();
  /** how many quotes deep the line is, */
  const depths = new Map<number, number>();
  /** and its leading `> `s, on the cursor's line. */
  const quoteMarks = new Map<number, { from: number; to: number; text: string }>();
  const seenQuotes = new Set<number>(); // a node is entered once per visible range
  const spacesAfter = (pos: number) => /^[ \t]*/.exec(doc.sliceString(pos, doc.lineAt(pos).to))![0].length;
  const addLead = (from: number, to: number) => {
    const start = doc.lineAt(from).from;
    const at = leads.get(start) ?? start;
    if (to > at && !doc.sliceString(at, from).trim()) leads.set(start, to);
  };
  // Hidden off the cursor's line; on it, the highlighter dims them.
  const conceal = (from: number, to: number) => {
    // A view plugin may not hide a line break.
    const end = Math.min(to, doc.lineAt(from).to);
    addLead(from, end);
    if (end > from && !isActive(from)) decos.push(hidden.range(from, end));
  };

  for (const { from, to } of view.visibleRanges) {
    syntaxTree(view.state).iterate({
      from,
      to,
      enter(node) {
        const name = node.name;
        if (/^ATXHeading[1-6]$/.test(name)) {
          const level = Math.min(3, Number(name.slice(-1)));
          decos.push(line(`nx-hline nx-hline${level}`).range(doc.lineAt(node.from).from));
        } else if (name === 'HeaderMark') {
          if (!node.node.parent?.name.startsWith('ATX')) return;
          const after = spacesAfter(node.to);
          conceal(node.from, node.to + after);
          // The opening `#`s go in the margin, so the heading's text stays where it is off the line.
          const l = doc.lineAt(node.from);
          if (isActive(node.from) && /^ {0,3}$/.test(doc.sliceString(l.from, node.from))) {
            decos.push(markerBox('hash', widths.em(doc.sliceString(node.from, node.to + after))).range(node.from, node.to + after));
          }
        } else if (name === 'EmphasisMark' || name === 'StrikethroughMark') {
          conceal(node.from, node.to);
        } else if (name === 'CodeMark') {
          if (node.node.parent?.name === 'InlineCode') conceal(node.from, node.to);
        } else if (name === 'Link') {
          const url = linkUrl(node.node);
          const [open, close] = node.node.getChildren('LinkMark');
          if (!url || !close || close.from <= open.to) return;
          decos.push(linkText.range(open.to, close.from), (isActive(node.from) ? href : openHref).range(open.to, close.from));
          conceal(open.from, open.to);
          conceal(close.from, node.to); // "](address)"
        } else if (name === 'LinkMark') {
          if (node.node.parent?.name === 'Autolink') conceal(node.from, node.to);
        } else if (name === 'URL') {
          const parent = node.node.parent?.name;
          if (parent !== 'Link' && parent !== 'Image' && parent !== 'LinkReference') {
            decos.push((isActive(node.from) ? href : openHref).range(node.from, node.to));
          }
        } else if (name === 'Blockquote') {
          if (seenQuotes.has(node.from)) return;
          seenQuotes.add(node.from);
          for (let pos = node.from; pos <= node.to; ) {
            const l = doc.lineAt(pos);
            depths.set(l.from, (depths.get(l.from) ?? 0) + 1);
            pos = l.to + 1;
          }
        } else if (name === 'QuoteMark') {
          const after = doc.sliceString(node.to, node.to + 1) === ' ' ? 1 : 0;
          conceal(node.from, node.to + after);
          // The line's leading `> `s go into the quote's padding, so the text stays put.
          const l = doc.lineAt(node.from);
          if (isActive(node.from) && /^[ \t>]*$/.test(doc.sliceString(l.from, node.from))) {
            const first = quoteMarks.get(l.from);
            const text = (first?.text ?? '') + doc.sliceString(node.from, node.to + after);
            quoteMarks.set(l.from, { from: first?.from ?? node.from, to: node.to + after, text });
          }
        } else if (name === 'FencedCode') {
          const first = doc.lineAt(node.from).number;
          const last = doc.lineAt(node.to).number;
          for (let n = first; n <= last; n++) {
            const cls = `nx-codeblock${n === first ? ' nx-codeblock--first' : ''}${n === last ? ' nx-codeblock--last' : ''}`;
            decos.push(line(cls).range(doc.line(n).from));
          }
          return; // no inline styling inside code blocks
        } else if (name === 'HorizontalRule') {
          if (!isActive(node.from)) {
            decos.push(line('nx-hr').range(doc.lineAt(node.from).from));
            conceal(node.from, node.to);
          }
        } else if (name === 'ListMark') {
          const box = node.node.parent?.getChild('Task')?.getChild('TaskMarker');
          // A `[ ]` on a later line is text, as it always was.
          const task = box && doc.lineAt(box.from).number === doc.lineAt(node.from).number ? box : null;
          const bullet = /[-*+]/.test(doc.sliceString(node.from, node.to));
          const marker: Marker = task ? 'check' : bullet ? 'bullet' : 'text';
          const active = isActive(node.from);
          if (task) {
            // Off the line `- [ ]` is a checkbox; on it, text in a box as wide (`markerBox`).
            const checked = /x/i.test(doc.sliceString(task.from, task.to));
            if (active) decos.push(markerBox('task', widths.em(doc.sliceString(node.from, task.to))).range(node.from, task.to));
            else {
              conceal(node.from, task.from);
              decos.push(Decoration.replace({ widget: new CheckboxWidget(checked) }).range(task.from, task.to));
            }
          } else if (bullet) {
            if (active) decos.push(markerBox('bullet', widths.em(doc.sliceString(node.from, node.to))).range(node.from, node.to));
            else decos.push(Decoration.replace({ widget: new BulletWidget() }).range(node.from, node.to));
          } else if (active) decos.push(dimMark.range(node.from, node.to));
          const end = task?.to ?? node.to;
          const start = end + spacesAfter(end); // of the item's text
          addLead(node.from, start);
          decos.push(...listIndent(doc, widths, node.node, task, marker, start));
        } else if (name === 'TaskMarker') {
          const checked = /x/i.test(doc.sliceString(node.from, node.to));
          const task = node.node.parent;
          if (checked && task && task.to > node.to + 1) decos.push(Decoration.mark({ class: 'nx-task-done' }).range(node.to + 1, task.to));
        }
      },
    });
  }
  for (const [start, depth] of depths) {
    decos.push(Decoration.line({ class: 'nx-quote', attributes: { style: `--nx-depth: ${depth}` } }).range(start));
  }
  for (const { from, to, text } of quoteMarks.values()) decos.push(markerBox('quote', widths.em(text)).range(from, to));
  // Such a line wraps only in its text: a long first word would leave the markers, or nothing, alone on the first line.
  for (const [start, at] of leads) {
    if ((depths.get(start) ?? 0) > 10) continue; // more `> `s than fit on a line: they wrap too
    const { to } = doc.lineAt(start);
    decos.push(leadLine.range(start));
    if (at < to) decos.push(leadText.range(at, to));
  }
  return Decoration.set(decos, true);
}

/** Builds the live styling again, with widths measured anew (a font has loaded). */
const remeasure = StateEffect.define<null>();

function livePlugin(showActive: boolean) {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      widths: TextWidths;
      constructor(readonly view: EditorView) {
        this.widths = new TextWidths(view);
        this.decorations = build(view, showActive, this.widths);
        document.fonts.addEventListener('loadingdone', this.fontsLoaded);
      }
      fontsLoaded = () => {
        this.widths.reset();
        this.view.dispatch({ effects: remeasure.of(null) });
      };
      update(u: ViewUpdate) {
        if (
          u.docChanged ||
          u.viewportChanged ||
          u.selectionSet ||
          u.focusChanged ||
          syntaxTree(u.startState) !== syntaxTree(u.state) ||
          u.transactions.some((tr) => tr.effects.some((e) => e.is(remeasure)))
        ) {
          this.decorations = build(u.view, showActive, this.widths);
        }
      }
      destroy() {
        document.fonts.removeEventListener('loadingdone', this.fontsLoaded);
      }
    },
    { decorations: (v) => v.decorations }
  );
}

/** Only web addresses open; everything else (`javascript:`, `file:`, ...) is inert. */
export function webHref(address: string): string | null {
  const text = /^[a-z][a-z0-9+.-]*:/i.test(address) ? address : /^[\w-]+(\.[\w-]+)+/.test(address) ? `https://${address}` : '';
  try {
    const url = new URL(text);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

/** Where this click leads: a link off the cursor's line on a plain click, any link with Ctrl/Cmd. */
function clickedHref(e: MouseEvent, view: EditorView): string | null {
  if (e.button !== 0 || e.shiftKey || e.altKey) return null;
  const el = e.target instanceof Element ? e.target.closest('.nx-href') : null;
  if (!el || (!el.matches('.nx-href--open') && !e.ctrlKey && !e.metaKey)) return null;
  for (let node: SyntaxNode | null = syntaxTree(view.state).resolveInner(view.posAtDOM(el), 1); node; node = node.parent) {
    const url = node.name === 'Autolink' ? node.getChild('URL') : node.name === 'URL' && node.parent?.name !== 'Link' ? node : linkUrl(node);
    if (url) return webHref(view.state.sliceDoc(url.from, url.to).replace(/^<(.*)>$/, '$1'));
  }
  return null;
}

/** A link reads as a link until the cursor is on its line; there a plain click edits it. */
const linkClicks = EditorView.domEventHandlers({
  mousedown(e, view) {
    if (!clickedHref(e, view)) return false;
    e.preventDefault(); // the cursor stays put
    return true;
  },
  click(e, view) {
    const target = clickedHref(e, view);
    if (!target) return false;
    e.preventDefault();
    window.open(target, '_blank', 'noopener,noreferrer');
    return true;
  },
});

/** Ctrl/Cmd+Enter: the checkbox of the cursor's line, for the keyboard. */
function toggleTaskOnLine(view: EditorView): boolean {
  const { from, to } = view.state.doc.lineAt(view.state.selection.main.head);
  let marker = -1;
  syntaxTree(view.state).iterate({
    from,
    to,
    enter(node) {
      if (node.name === 'TaskMarker' && node.from >= from) marker = node.from;
    },
  });
  return marker >= 0 && toggleTask(view, marker);
}

/* ---------- bold and italic (Ctrl/Cmd+B, Ctrl/Cmd+I) ---------- */

/** How many `ch` (up to 3) run back from `pos` (-1) or on from it (1). */
function markerRun(state: EditorState, pos: number, dir: 1 | -1, ch: string): number {
  const text = dir === 1 ? state.sliceDoc(pos, pos + 3) : state.sliceDoc(Math.max(0, pos - 3), pos);
  let n = 0;
  while (n < text.length && text[dir === 1 ? n : text.length - 1 - n] === ch) n++;
  return n;
}

/** Whether `n` markers on both sides make text bold (size 2) or italic (size 1): `***x***` is both. */
const styledBy = (n: number, size: 1 | 2) => (size === 2 ? n >= 2 : n % 2 === 1);

/**
 * Toggles bold (`**`, size 2) or italic (`*`, size 1) on every selection, in one undo step. Markers
 * around the selection or just inside it come off (`_` counts too); otherwise `*` go around it. A
 * cursor gets empty markers to type into, which the same shortcut takes away again.
 */
function toggleEmphasis(size: 1 | 2): StateCommand {
  return ({ state, dispatch }) => {
    if (state.readOnly) return false;
    const changes = state.changeByRange((range) => {
      // A selection's outer spaces stay outside the markers (`** x**` would not be bold).
      const text = state.sliceDoc(range.from, range.to);
      const lead = text.length - text.trimStart().length;
      const from = text.trim() ? range.from + lead : range.from;
      const to = text.trim() ? range.to - (text.length - text.trimEnd().length) : range.to;
      const at = (a: number, b: number) => (range.anchor <= range.head ? EditorSelection.range(a, b) : EditorSelection.range(b, a));
      for (const ch of ['*', '_']) {
        if (styledBy(Math.min(markerRun(state, from, -1, ch), markerRun(state, to, 1, ch)), size)) {
          return { changes: [{ from: from - size, to: from }, { from: to, to: to + size }], range: at(from - size, to - size) };
        }
      }
      for (const ch of to > from ? ['*', '_'] : []) {
        // Leaves at least one character between the markers.
        const n = Math.min(markerRun(state, from, 1, ch), markerRun(state, to, -1, ch), Math.floor((to - from - 1) / 2));
        if (styledBy(n, size)) {
          return { changes: [{ from, to: from + size }, { from: to - size, to }], range: at(from, to - 2 * size) };
        }
      }
      const marker = '*'.repeat(size);
      return { changes: [{ from, insert: marker }, { from: to, insert: marker }], range: at(from + size, to + size) };
    });
    dispatch(state.update(changes, { scrollIntoView: true, userEvent: 'input.format', annotations: isolateHistory.of('full') }));
    return true;
  };
}

/**
 * Typing `*`, `_` or `` ` `` over a selection wraps it instead of replacing it, keeping the inner
 * text selected so a second `*` makes it bold. One undo step per keystroke. Typed input only (not
 * paste), like closeBrackets; a cursor, or a selection across lines, gets the character as usual.
 */
const wrapOnType = EditorView.inputHandler.of((view, _from, _to, insert) => {
  const { state } = view;
  if (state.readOnly || view.composing || !WRAP_MARKERS.has(insert)) return false;
  const spans = state.selection.ranges.map((range) => wrapSpan(state.sliceDoc(range.from, range.to)));
  if (!spans.some(Boolean)) return false;
  const changes = state.changeByRange((range) => {
    const span = spans[state.selection.ranges.indexOf(range)];
    if (!span) return { changes: { from: range.from, to: range.to, insert }, range: EditorSelection.cursor(range.from + 1) };
    const from = range.from + span.start;
    const to = range.from + span.end;
    const inner = range.anchor <= range.head ? EditorSelection.range(from + 1, to + 1) : EditorSelection.range(to + 1, from + 1);
    return { changes: [{ from, insert }, { from: to, insert }], range: inner };
  });
  view.dispatch(state.update(changes, { scrollIntoView: true, userEvent: 'input.type', annotations: isolateHistory.of('full') }));
  return true;
});

/** Esc leaves the editor (so `/` reaches the search bar and Tab moves on); a selection collapses first. */
function leaveEditor(view: EditorView): boolean {
  const { ranges, main } = view.state.selection;
  if (ranges.length > 1 || !main.empty) return false;
  view.contentDOM.blur();
  return true;
}

/* ---------- search hits (preview highlight + flash in the editor) ---------- */

/** Every match of `query` in the text, marked with `cls`; the one at `current` with `cls--current` too. */
function hitMarks(doc: string, query: string, cls: string, current = -1): DecorationSet {
  return Decoration.set(
    findHits(doc, query).map(({ from, to }) => Decoration.mark({ class: from === current ? `${cls} ${cls}--current` : cls }).range(from, to))
  );
}

/** The marks of a preview, whose text never changes: worked out once. */
const previewHits = (query: string) =>
  StateField.define<DecorationSet>({
    create: (state) => hitMarks(state.doc.toString(), query, 'nx-hit'),
    update: (marks, tr) => marks.map(tr.changes),
    provide: (field) => EditorView.decorations.from(field),
  });

/** Marks the matches of a query for a moment, the one at `at` stronger; null ends it. */
export const setFlash = StateEffect.define<{ query: string; at: number } | null>();
/** The length of the `nx-flash` animation. */
export const FLASH_MS = 1800;

const flash = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, tr) {
    let next = marks.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setFlash)) next = effect.value ? hitMarks(tr.newDoc.toString(), effect.value.query, 'nx-flash', effect.value.at) : Decoration.none;
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

/* ---------- changes from outside ---------- */

/** Marks a change that is not the user's own typing here (a pull, an undo, taking theirs). */
const external = Annotation.define<boolean>();

/** Brings the editor to `body` by replacing only what differs, so the cursor and the scroll position stay. */
export function applyExternal(view: EditorView, body: string) {
  const now = view.state.doc.toString();
  const shorter = Math.min(now.length, body.length);
  let start = 0;
  while (start < shorter && now[start] === body[start]) start++;
  let end = 0;
  while (end < shorter - start && now[now.length - 1 - end] === body[body.length - 1 - end]) end++;
  view.dispatch({
    changes: { from: start, to: now.length - end, insert: body.slice(start, body.length - end) },
    annotations: [external.of(true), Transaction.addToHistory.of(false)],
  });
}

/* ---------- public builders ---------- */

const theme = EditorView.theme({
  '&': { backgroundColor: 'transparent' },
  '&.cm-focused': { outline: 'none' },
  '.cm-content': { caretColor: 'var(--text)', fontFamily: 'inherit' },
  '.cm-scroller': { fontFamily: 'inherit', lineHeight: 'inherit' },
});

export function editorExtensions(opts: {
  /** Called with the whole text on every change made in this editor. */
  onChange: (body: string) => void;
  onBlur: () => void;
  /** Esc, before it leaves the editor; whether it did something. */
  onEscape: () => boolean;
  /** Called with every transaction's changes, whoever made them. */
  onDocChange: (changes: ChangeDesc) => void;
  label: string;
  placeholder: string;
}): Extension[] {
  return [
    history(),
    drawSelection(),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({ 'aria-label': opts.label }),
    indentUnit.of('    '),
    EditorState.tabSize.of(4),
    // Not markdown(): it bundles the HTML, CSS and JS languages.
    markdownLanguage,
    keymap.of([
      { key: 'Mod-Enter', run: toggleTaskOnLine },
      // Ahead of defaultKeymap, which binds Mod-i to selectParentSyntax.
      { key: 'Mod-b', run: toggleEmphasis(2), preventDefault: true },
      { key: 'Mod-i', run: toggleEmphasis(1), preventDefault: true },
      { key: 'Escape', run: (view) => opts.onEscape() || leaveEditor(view) },
      ...markdownKeymap,
      indentWithTab,
      ...defaultKeymap,
      ...historyKeymap,
    ]),
    wrapOnType,
    syntaxHighlighting(highlight),
    livePlugin(true),
    linkClicks,
    flash,
    placeholder(opts.placeholder),
    theme,
    EditorView.domEventHandlers({ blur: () => opts.onBlur() }),
    EditorView.updateListener.of((u) => {
      if (u.docChanged) opts.onDocChange(u.changes);
      if (u.transactions.some((tr) => tr.docChanged && !tr.annotation(external))) opts.onChange(u.state.doc.toString());
    }),
  ];
}

/** Read-only, for a search result: links and checkboxes are inert, the row takes the click. */
export function previewExtensions(query: string): Extension[] {
  return [
    EditorView.lineWrapping,
    EditorState.readOnly.of(true),
    EditorView.editable.of(false),
    markdownLanguage,
    syntaxHighlighting(highlight),
    livePlugin(false),
    theme,
    ...(query.trim() ? [previewHits(query)] : []),
  ];
}

/** Cursor before the hit at `at`, centered, and every match flashes. */
function goTo(view: EditorView, query: string, at: number) {
  view.dispatch({ effects: setFlash.of(null) }); // a flash still running starts over
  view.dispatch({ selection: { anchor: at }, effects: [setFlash.of({ query, at }), EditorView.scrollIntoView(at, { y: 'center' })] });
}

/** Goes to the best match and returns where it is; without one (no query) the cursor goes to the start. */
export function land(view: EditorView, query = ''): number | null {
  const doc = view.state.doc.toString();
  const best = bestHit(doc, query);
  const hit = best === undefined ? undefined : findHits(doc, query).find((h) => h.from <= best && best < h.to);
  if (hit) {
    goTo(view, query, hit.from);
    return hit.from;
  }
  view.dispatch({ selection: { anchor: 0 }, effects: setFlash.of(null) });
  return null;
}

/** Goes to the next (1) or previous (-1) match from the cursor, around the ends; returns where it is. */
export function step(view: EditorView, query: string, direction: 1 | -1): number | null {
  const hits = findHits(view.state.doc.toString(), query);
  if (hits.length === 0) return null;
  const { head } = view.state.selection.main;
  const hit = direction === 1 ? (hits.find((h) => h.from > head) ?? hits[0]) : (hits.filter((h) => h.from < head).pop() ?? hits[hits.length - 1]);
  goTo(view, query, hit.from);
  return hit.from;
}

/** How many matches there are, and which one (from 1) starts at `at`. */
export function countHits(view: EditorView, query: string, at: number | null): { at: number | null; count: number } {
  const hits = findHits(view.state.doc.toString(), query);
  const index = hits.findIndex((h) => h.from === at);
  return { at: index < 0 ? null : index + 1, count: hits.length };
}

export { EditorView, EditorState };
