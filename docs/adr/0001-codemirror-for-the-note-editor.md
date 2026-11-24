# CodeMirror 6 for the note editor

Notes are stored as plain Markdown text and edited with live styling, like
Obsidian but lighter: headings grow, markers dim away from the cursor line,
lists continue on Enter, `- [ ]` becomes a clickable checkbox. We build the
editor on CodeMirror 6 (`@codemirror/lang-markdown` plus our own decorations)
instead of a hand-written `contenteditable`. This is a deliberate exception to
"custom controls only": multi-line live styling, undo history, IME and mobile
input are too large and too fragile to build ourselves. It is lazy-loaded with
the Notes view, so the board's bundle stays the same.

## Considered options

- **Hand-written `contenteditable`** (like `RichInput`): fits the custom-controls
  rule, but `RichInput` is one line; a multi-line document editor is a project
  of its own.
- **WYSIWYG (TipTap/ProseMirror)**: stores rich JSON/HTML in the vault instead
  of Markdown, which loses portable and diff-friendly text, and is heavier.
- **Textarea plus preview toggle**: cheap, but not the "nicer editor" asked for.
