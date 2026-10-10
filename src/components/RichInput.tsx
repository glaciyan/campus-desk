import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react';

/** A course name shown as a tag inside the text, drawn exactly like a task card's course tag. */
export interface InlineChip {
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
  /** Plain text; a chip contributes its title to it. */
  value: string;
  /** Offset of the chip's title within `value` (-1 or null chip: none). */
  chip: InlineChip | null;
  chipAt: number;
  placeholder: string;
  /** Gray completion shown after the text. */
  ghostRest: string;
  /** Gray chip shown after the text instead of the completion (a quick answer or the selected row's outcome). */
  answer: string | null;
  onChange: (value: string, chipIntact: boolean) => void;
  onKeyDown: (e: KeyboardEvent) => void;
  onFocus: () => void;
  expanded: boolean;
}

const chipStyle = (chip: InlineChip) => ({ '--course-color': chip.color }) as CSSProperties;

/** Replaces the editor's content: text, the chip atom, text. */
function fill(el: HTMLElement, value: string, chip: InlineChip | null, chipAt: number) {
  el.replaceChildren();
  if (chip && chipAt >= 0) {
    el.append(document.createTextNode(value.slice(0, chipAt)));
    const tag = document.createElement('span');
    tag.className = 'card__course finder__editor-chip';
    tag.dataset.chip = '';
    tag.contentEditable = 'false';
    tag.style.setProperty('--course-color', chip.color);
    tag.textContent = chip.title;
    el.append(tag, document.createTextNode(value.slice(chipAt + chip.title.length)));
  } else if (value) {
    el.append(document.createTextNode(value));
  }
}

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
      // Inside the chip: land right after it.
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
 * Single-line text field that can show a course tag inline. A contenteditable
 * holds the real text (so typing, selection and IME stay native); the chip is
 * a non-editable atom whose text is its title, which keeps `value` a plain
 * string for the search sources. A hidden mirror behind it draws the ghost
 * completion / answer at the right x offset.
 */
const RichInput = forwardRef<RichInputHandle, Props>(function RichInput(
  { value, chip, chipAt, placeholder, ghostRest, answer, onChange, onKeyDown, onFocus, expanded },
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
    const domChip = node.querySelector('[data-chip]');
    const domMatches =
      node.textContent === value &&
      !!domChip === (!!chip && chipAt >= 0) &&
      (!domChip || (node.childNodes[1] === domChip && node.childNodes[0].textContent?.length === chipAt));
    if (domMatches) return;
    const focused = document.activeElement === node;
    fill(node, value, chip, chipAt);
    if (focused) placeCaret(node, value.length);
  });

  const hasChip = !!chip && chipAt >= 0;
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
          onChange(node.textContent ?? '', !!node.querySelector('[data-chip]'));
        }}
        onPaste={(e) => {
          e.preventDefault();
          document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s*\n\s*/g, ' '));
        }}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
      />
      {(answer || ghostRest || hasChip) && (
        <span className="finder__ghost" aria-hidden>
          {hasChip ? (
            <>
              <span className="finder__ghost-typed">{value.slice(0, chipAt)}</span>
              <span className="card__course finder__editor-chip finder__ghost-typed" style={chipStyle(chip)}>
                {chip.title}
              </span>
              <span className="finder__ghost-typed">{value.slice(chipAt + chip.title.length)}</span>
            </>
          ) : (
            <span className="finder__ghost-typed">{value}</span>
          )}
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
