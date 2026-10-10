import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

/** What an inline chip stands for; its `title` is the text it occupies. */
export interface InlineChip {
  kind: 'course' | 'task' | 'date' | 'status';
  id: string;
  title: string;
  color: string;
}

export interface RichInputHandle {
  focus: () => void;
  select: () => void;
  blur: () => void;
  /** True when the caret is collapsed at the very end of the text. */
  caretAtEnd: () => boolean;
}

interface Props {
  /** Plain text; every chip contributes its title to it. */
  value: string;
  /** Chips whose titles occur in `value`; positioned by finding those titles. */
  chips: InlineChip[];
  placeholder: string;
  /** Gray completion shown after the text. */
  ghostRest: string;
  /** Gray chip shown after the text instead of the completion (a quick answer or the selected row's outcome). */
  answer: string | null;
  onChange: (value: string, chips: InlineChip[]) => void;
  onKeyDown: (e: KeyboardEvent) => void;
  onFocus: () => void;
  expanded: boolean;
}

/** Classes and variables that make a chip look like its counterpart on a card or column. */
function chipClass(kind: InlineChip['kind']) {
  const base = 'card__course finder__editor-chip';
  if (kind === 'date') return `${base} finder__chip--gray`;
  if (kind === 'status') return `${base} finder__chip--gray finder__chip--dot`;
  return base;
}

function chipStyle(chip: InlineChip): CSSProperties {
  return { '--course-color': chip.kind === 'course' || chip.kind === 'task' ? chip.color : undefined, '--dot-color': chip.color } as CSSProperties;
}

/** Chips in text order with their offsets in `value`. */
function place(value: string, chips: InlineChip[]) {
  const found: { chip: InlineChip; start: number }[] = [];
  for (const chip of chips) {
    const start = value.indexOf(chip.title);
    if (start < 0) continue;
    const end = start + chip.title.length;
    if (found.some((f) => start < f.start + f.chip.title.length && end > f.start)) continue;
    found.push({ chip, start });
  }
  return found.sort((x, y) => x.start - y.start);
}

function chipElement(chip: InlineChip): HTMLElement {
  const tag = document.createElement('span');
  tag.className = chipClass(chip.kind);
  tag.contentEditable = 'false';
  tag.dataset.chip = '';
  tag.dataset.kind = chip.kind;
  tag.dataset.id = chip.id;
  tag.dataset.color = chip.color;
  tag.dataset.title = chip.title;
  if (chip.kind === 'course' || chip.kind === 'task') tag.style.setProperty('--course-color', chip.color);
  tag.style.setProperty('--dot-color', chip.color);
  tag.textContent = chip.title;
  return tag;
}

/** Replaces the editor's content: text, chip, text, chip, … */
function fill(el: HTMLElement, value: string, chips: InlineChip[]) {
  el.replaceChildren();
  let at = 0;
  for (const { chip, start } of place(value, chips)) {
    el.append(document.createTextNode(value.slice(at, start)), chipElement(chip));
    at = start + chip.title.length;
  }
  if (at < value.length || el.childNodes.length > 0) el.append(document.createTextNode(value.slice(at)));
  else if (value) el.append(document.createTextNode(value));
}

/** The chips currently in the DOM, in text order. */
function readChips(el: HTMLElement): InlineChip[] {
  return Array.from(el.querySelectorAll<HTMLElement>('[data-chip]')).map((n) => ({
    kind: n.dataset.kind as InlineChip['kind'],
    id: n.dataset.id ?? '',
    color: n.dataset.color ?? '',
    title: n.dataset.title ?? '',
  }));
}

const signature = (chips: InlineChip[]) => chips.map((c) => `${c.kind}:${c.id}:${c.title}`).join('|');

function caretOffset(el: HTMLElement): number | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !el.contains(sel.anchorNode)) return null;
  const range = sel.getRangeAt(0).cloneRange();
  range.selectNodeContents(el);
  range.setEnd(sel.getRangeAt(0).endContainer, sel.getRangeAt(0).endOffset);
  return range.toString().length;
}

function placeCaret(el: HTMLElement, offset: number) {
  const range = document.createRange();
  let left = offset;
  let placed = false;
  for (const node of Array.from(el.childNodes)) {
    const len = node.textContent?.length ?? 0;
    if (node.nodeType === Node.TEXT_NODE) {
      if (left <= len) {
        range.setStart(node, left);
        placed = true;
        break;
      }
    } else if (left < len) {
      // Inside a chip: land right after it.
      range.setStartAfter(node);
      placed = true;
      break;
    }
    left -= len;
  }
  if (!placed) range.selectNodeContents(el);
  range.collapse(placed);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

/**
 * Single-line text field that can show chips inline (course, task, date,
 * status), drawn like their counterparts on cards and columns. A
 * contenteditable holds the real text (so typing, selection and IME stay
 * native); a chip is a non-editable atom whose text is its title, which keeps
 * `value` a plain string for the search sources. A hidden mirror behind it
 * draws the ghost completion / answer at the right x offset.
 */
const RichInput = forwardRef<RichInputHandle, Props>(function RichInput(
  { value, chips, placeholder, ghostRest, answer, onChange, onKeyDown, onFocus, expanded },
  ref
) {
  const el = useRef<HTMLDivElement>(null);

  useImperativeHandle(ref, () => ({
    focus: () => {
      const node = el.current;
      if (!node) return;
      node.focus();
      if (caretOffset(node) === null) placeCaret(node, value.length);
    },
    select: () => {
      const node = el.current;
      if (!node) return;
      const range = document.createRange();
      range.selectNodeContents(node);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    },
    blur: () => el.current?.blur(),
    caretAtEnd: () => {
      const node = el.current;
      const sel = window.getSelection();
      return !!node && !!sel?.isCollapsed && caretOffset(node) === (node.textContent ?? '').length;
    },
  }));

  // Rebuild the DOM only when the model disagrees with it (programmatic changes);
  // while typing they agree, so the native caret is never disturbed.
  useLayoutEffect(() => {
    const node = el.current;
    if (!node) return;
    const wanted = place(value, chips).map((p) => p.chip);
    if (node.textContent === value && signature(readChips(node)) === signature(wanted)) return;
    const focused = document.activeElement === node;
    fill(node, value, chips);
    if (focused) placeCaret(node, value.length);
  });

  const placed = place(value, chips);
  return (
    <span className="finder__field">
      <div
        ref={el}
        className="finder__editor"
        contentEditable
        suppressContentEditableWarning
        role="combobox"
        aria-label="Search"
        aria-expanded={expanded}
        aria-multiline="false"
        data-placeholder={placeholder}
        spellCheck={false}
        onInput={() => {
          const node = el.current;
          if (!node) return;
          // A lone <br> can linger after deleting everything and would hide the placeholder.
          if (!node.textContent) node.replaceChildren();
          onChange(node.textContent ?? '', readChips(node));
        }}
        onPaste={(e) => {
          e.preventDefault();
          document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s*\n\s*/g, ' '));
        }}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
      />
      {(answer || ghostRest || placed.length > 0) && (
        <span className="finder__ghost" aria-hidden>
          {(() => {
            const parts: ReactNode[] = [];
            let at = 0;
            for (const { chip, start } of placed) {
              parts.push(<span key={`t${start}`} className="finder__ghost-typed">{value.slice(at, start)}</span>);
              parts.push(
                <span key={`c${start}`} className={`${chipClass(chip.kind)} finder__ghost-typed`} style={chipStyle(chip)}>
                  {chip.title}
                </span>
              );
              at = start + chip.title.length;
            }
            parts.push(<span key="end" className="finder__ghost-typed">{value.slice(at)}</span>);
            return parts;
          })()}
          {answer ? (
            <span className="card__course finder__editor-chip finder__chip--gray finder__answer">{answer}</span>
          ) : (
            ghostRest && (
              <>
                <span className="finder__ghost-rest">{ghostRest}</span>
                <kbd className="finder__ghost-tab">tab</kbd>
              </>
            )
          )}
        </span>
      )}
    </span>
  );
});

export default RichInput;
