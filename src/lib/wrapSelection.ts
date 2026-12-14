/**
 * Typing a Markdown marker over a selection wraps it (`*` gives `*text*`, a second `*` gives
 * `**text**`) instead of replacing it. Shared by the note editor and the Large Task description.
 */

/** The characters that wrap a selection when typed over it: what the live styling and `Markdown.tsx` render. */
export const WRAP_MARKERS: ReadonlySet<string> = new Set(['*', '_', '`']);

/**
 * Where in `selected` the markers go: the selection without its outer spaces (`*word* `, not
 * `*word *`, which would not render). Null when a typed marker should just replace the selection:
 * nothing selected, only spaces, or a line break inside (emphasis doesn't cross lines).
 */
export function wrapSpan(selected: string): { start: number; end: number } | null {
  if (!selected.trim() || selected.includes('\n')) return null;
  return { start: selected.length - selected.trimStart().length, end: selected.trimEnd().length };
}

/**
 * For a textarea's `beforeinput`: wraps the selection when the typed text is a marker, with
 * `execCommand('insertText')` so the browser's own undo keeps working, and keeps the inner text
 * selected so the next marker wraps again. Whether it did (the event is then cancelled).
 */
export function wrapTextareaSelection(el: HTMLTextAreaElement, e: InputEvent): boolean {
  if (e.inputType !== 'insertText' || e.isComposing || !e.data || !WRAP_MARKERS.has(e.data)) return false;
  const { selectionStart, selectionEnd, value } = el;
  const span = wrapSpan(value.slice(selectionStart, selectionEnd));
  if (!span) return false;
  e.preventDefault();
  const from = selectionStart + span.start;
  const to = selectionStart + span.end;
  const wrapped = e.data + value.slice(from, to) + e.data;
  el.setSelectionRange(from, to);
  // execCommand keeps the change on the browser's undo stack; where it is missing, set the text directly.
  if (!document.execCommand?.('insertText', false, wrapped)) {
    el.setRangeText(wrapped, from, to);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  el.setSelectionRange(from + 1, to + 1);
  return true;
}
