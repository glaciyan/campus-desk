import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { t } from '../i18n';
import { normalize, signature, type Pill, type Token } from '../search/tokens';
import type { HintPart } from '../search';

export interface RichInputHandle {
  focus: () => void;
  /** Focus with the caret in the open slot (or at the end), wherever it was before. */
  focusEnd: () => void;
  select: () => void;
  blur: () => void;
  /** True when the caret is collapsed at the very end of the text. */
  caretAtEnd: () => boolean;
}

interface Props {
  tokens: Token[];
  placeholder: string;
  /** Gray completion: inside the open slot when there is one, else after the text. */
  ghostRest: string;
  /** Show the `tab` key cap (Tab does something for the highlighted row). */
  tabHint: boolean;
  /** Placeholders for missing arguments, after the ghost. */
  hint: HintPart[];
  /** Gray tag at the end (a quick answer or the selected row's outcome). */
  tag: string | null;
  onChange: (tokens: Token[]) => void;
  onKeyDown: (e: KeyboardEvent) => void;
  onFocus: () => void;
  expanded: boolean;
}

/** Zero-width space: gives an empty input pill a text node for the caret. Never part of the value. */
const ZWSP = '​';
const stripZwsp = (s: string) => s.replace(/​/g, '');

/** Classes that make a pill look like its counterpart on a card or column. */
function pillClass(kind: Pill['kind']) {
  const base = 'card__course finder__editor-chip';
  if (kind === 'command') return `${base} finder__chip--command`;
  if (kind === 'text') return `${base} finder__chip--text`;
  if (kind === 'date') return `${base} finder__chip--gray`;
  return base;
}

function pillStyle(p: Pill): CSSProperties {
  return { '--course-color': p.kind === 'course' || p.kind === 'task' ? p.color : undefined, '--dot-color': p.color } as CSSProperties;
}

function pillElement(p: Pill): HTMLElement {
  const tag = document.createElement('span');
  tag.className = pillClass(p.kind);
  tag.contentEditable = 'false';
  tag.dataset.pill = '';
  tag.dataset.kind = p.kind;
  tag.dataset.id = p.id;
  tag.dataset.color = p.color;
  tag.dataset.label = p.label;
  if (p.kind === 'course' || p.kind === 'task') tag.style.setProperty('--course-color', p.color);
  tag.style.setProperty('--dot-color', p.color);
  tag.textContent = p.label;
  return tag;
}

/** An input pill: an editable box (unlike pills) holding the parameter's text. */
function inputElement(param: string, placeholder: string, value: string): HTMLElement {
  const box = document.createElement('span');
  box.className = 'finder__input';
  box.dataset.input = param;
  box.dataset.placeholder = placeholder;
  box.append(document.createTextNode(ZWSP + value));
  return box;
}

/** Replaces the editor's content with the tokens. */
function fill(el: HTMLElement, tokens: Token[]) {
  el.replaceChildren(
    ...tokens.map((t) =>
      t.type === 'text'
        ? document.createTextNode(t.text)
        : t.type === 'input'
          ? inputElement(t.param, t.placeholder, t.text)
          : pillElement(t.pill)
    )
  );
}

/** The tokens currently in the DOM (browsers may wrap text in extra elements; those are flattened). */
function readTokens(el: HTMLElement): Token[] {
  const out: Token[] = [];
  const walk = (node: Node) => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        const value = stripZwsp(child.textContent ?? '');
        if (value) out.push({ type: 'text', text: value });
      } else if (child instanceof HTMLElement && child.dataset.pill !== undefined) {
        const d = child.dataset;
        out.push({ type: 'pill', pill: { kind: d.kind as Pill['kind'], id: d.id ?? '', label: d.label ?? '', color: d.color ?? '' } });
      } else if (child instanceof HTMLElement && child.dataset.input !== undefined) {
        out.push({
          type: 'input',
          param: child.dataset.input,
          placeholder: child.dataset.placeholder ?? '',
          text: stripZwsp(child.textContent ?? ''),
        });
      } else if (child instanceof HTMLElement && child.tagName !== 'BR') walk(child);
    }
  };
  walk(el);
  return normalize(out);
}

function caretOffset(el: HTMLElement): number | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !el.contains(sel.anchorNode)) return null;
  const range = sel.getRangeAt(0).cloneRange();
  range.selectNodeContents(el);
  range.setEnd(sel.getRangeAt(0).endContainer, sel.getRangeAt(0).endOffset);
  return range.toString().length;
}

/** Puts the caret at the end of the input pill if there is one (that is where typing goes), else at the end. */
function placeCaret(el: HTMLElement) {
  const box = el.querySelector<HTMLElement>('[data-input]');
  const target = box ? box.lastChild : el.lastChild;
  const range = document.createRange();
  if (target?.nodeType === Node.TEXT_NODE) range.setStart(target, target.textContent?.length ?? 0);
  else {
    range.selectNodeContents(el);
    range.collapse(false);
  }
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

/**
 * Keeps the open slot's placeholder and ghost (both drawn by CSS after the
 * caret) in step; typing doesn't rebuild the DOM, so this runs on every render
 * and input.
 */
function markInputs(el: HTMLElement, ghost: string) {
  for (const box of Array.from(el.querySelectorAll<HTMLElement>('[data-input]'))) {
    box.toggleAttribute('data-empty', !stripZwsp(box.textContent ?? ''));
    if (ghost) box.dataset.ghost = ghost;
    else delete box.dataset.ghost;
  }
}

/**
 * Single-line field that shows pills inline (command, title, course, task,
 * date), drawn like their counterparts on cards and columns. A
 * contenteditable holds the real content (so typing, selection and IME stay
 * native); a pill is a non-editable atom, an input pill an editable box the
 * caret sits in. A mirror behind it draws the ghost completion, argument
 * placeholders and tag at the right x offset.
 */
const RichInput = forwardRef<RichInputHandle, Props>(function RichInput(
  { tokens, placeholder, ghostRest, tabHint, hint, tag, onChange, onKeyDown, onFocus, expanded },
  ref
) {
  const el = useRef<HTMLDivElement>(null);
  // An open slot is always last; its ghost is drawn inside it.
  const slotGhost = tokens[tokens.length - 1]?.type === 'input' ? ghostRest : '';
  const ghostRef = useRef(slotGhost);
  ghostRef.current = slotGhost;

  useImperativeHandle(ref, () => ({
    focus: () => {
      const node = el.current;
      if (!node) return;
      node.focus();
      if (caretOffset(node) === null) placeCaret(node);
    },
    focusEnd: () => {
      const node = el.current;
      if (!node) return;
      node.focus();
      placeCaret(node);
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
    if (signature(readTokens(node)) !== signature(tokens)) {
      const focused = document.activeElement === node;
      fill(node, tokens);
      if (focused) placeCaret(node);
    }
    markInputs(node, slotGhost);
  });

  const showMirror = ghostRest || tabHint || hint.length > 0 || tag || tokens.some((t) => t.type !== 'text');
  return (
    <span className="finder__field">
      <div
        ref={el}
        className="finder__editor"
        contentEditable
        suppressContentEditableWarning
        role="combobox"
        aria-label={t('search.aria')}
        aria-expanded={expanded}
        aria-multiline="false"
        data-placeholder={placeholder}
        spellCheck={false}
        onInput={() => {
          const node = el.current;
          if (!node) return;
          // A lone <br> can linger after deleting everything and would hide the placeholder.
          if (!node.textContent) node.replaceChildren();
          markInputs(node, ghostRef.current);
          onChange(readTokens(node));
        }}
        onPaste={(e) => {
          e.preventDefault();
          document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s*\n\s*/g, ' '));
        }}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
      />
      {showMirror && (
        <span className="finder__ghost" aria-hidden>
          {tokens.map((t, i) =>
            t.type === 'text' ? (
              <span key={i} className="finder__ghost-typed">
                {t.text}
              </span>
            ) : t.type === 'input' ? (
              // Same box as the real one, so what follows lines up.
              <span
                key={i}
                className="finder__input finder__ghost-typed"
                data-placeholder={t.placeholder}
                data-empty={t.text ? undefined : ''}
                data-ghost={slotGhost || undefined}
              >
                {t.text}
              </span>
            ) : (
              <span key={i} className={`${pillClass(t.pill.kind)} finder__ghost-typed`} style={pillStyle(t.pill)}>
                {t.pill.label}
              </span>
            )
          )}
          {ghostRest && !slotGhost && <span className="finder__ghost-rest">{ghostRest}</span>}
          {(tabHint || hint.length > 0 || tag) && (
            // Everything after the text sits in one row with even gaps.
            <span className="finder__after">
              {tabHint && <kbd className="finder__ghost-tab">tab</kbd>}
              {hint.map((part, i) =>
                part.plain ? (
                  <span key={i} className="finder__hint-plain">
                    {part.label}
                  </span>
                ) : (
                  <span key={i} className="finder__hint">
                    {part.lead && <span className="finder__hint-lead">{part.lead}</span>}
                    <span className={`finder__param${part.optional ? ' finder__param--optional' : ''}`}>{part.label}</span>
                  </span>
                )
              )}
              {tag && <span className="card__course finder__editor-chip finder__chip--gray finder__answer">{tag}</span>}
            </span>
          )}
        </span>
      )}
    </span>
  );
});

export default RichInput;
