# Notes

Status: shipped. Decisions made 2026-11-24.

Today, notes live in Notepad and get pasted into a task titled "notes" (course
set, no deadline). Notes become their own thing: written quickly from the
search bar, in an editor that styles Markdown as you type (a lighter Obsidian),
browsed in a Notes view. Terms: **Note**, **Notes view**, **Trash**, **Relevant note** in
`GLOSSARY.md`. Editor choice: `docs/adr/0001-codemirror-for-the-note-editor.md`.

## Data model

```ts
type Note = {
  id: string;
  semesterId: string;  // required; a note never changes semester
  courseId: string;    // '' = general note of that semester
  title: string;       // '' = untitled, labelled "Note · 24 Nov" (createdAt)
  body: string;        // Markdown
  createdAt: number;
  updatedAt: number;   // any edit (title, course, body)
  trashedAt?: number;  // present = in the Trash
  relevant?: true;     // present = marked relevant (purely visual)
};

type AppData = {
  // ...existing fields
  notes?: Note[];      // absent in older vaults
};
```

### Sync

`notes` is a **top-level, id-keyed array** like `links` (not nested in
`Semester`: that would make every keystroke conflict with course edits).
Extend `VaultDelta`, `diffAppData`, `applyDelta`, the overlap keys and the
history descriptions in `lib/sync.ts`. Two devices editing the same note
raise the existing `conflict` job; no text merge.

**Save beat.** Each delta carries the whole note, the Worker allows 300 writes
per 5 min, and every 100 deltas is a snapshot. So body edits debounce ~3 s
idle (other edits keep 600 ms) and flush on leaving the note, editor blur,
`visibilitychange` hidden and lock. `persistLocal()` still runs immediately.

### Lifecycle (dataOps)

- `note` command creates it (`createNote()` defaults, like `createTask()`).
- Leaving a note with empty title **and** empty body discards it, silently.
- Trash: one click sets `trashedAt` and offers undo (island). In the Trash:
  restore, delete permanently (`HoldButton`), Empty trash (`HoldButton`).
  Nothing expires.
- Undo of a deleted course or semester keeps later typing and never brings
  back a note deleted for good since (`applyUndo`).
- Relevant: the "!" toggle in the open note's meta line sets or clears
  `relevant` (`setNoteRelevant`); not an edit, so `updatedAt` stays and the
  "Last edited" sort doesn't move. Survives Trash and restore. No filter,
  sort or search token for it (yet).
- `removeCourse`: its notes get `courseId: ''` (become general), like links.
- `removeSemester`: its notes are deleted with its tasks and links.

## Search bar

- **`note` command** (DE `notiz`): slots are course first, then title, both
  optional; a pinned course fills the course. Enter creates the note, opens
  the Notes view and puts the cursor in the body. "New note" buttons call
  `openSearchWith` with `note`.
- **Plain search** finds notes by **title only** (untitled notes don't show)
  and only active, non-trashed notes of the active semester.
- **`notes` pill** (DE `notizen`): limits results to notes and searches title
  **and body**, forgiving mistakes. Order: the text as typed, then every word
  spelled right, then by score (rare words weigh more, typos less, titles
  double). Typos: 1 from 4 letters, 2 from 8; none in words with digits.
  Combines with a pinned course (`@databases notes join`).
  `notes` alone + Enter opens the Notes view.
- **Content-search preview:** the note rendered like the editor (same type),
  at one fixed height (112 px), hits highlighted, bottom faded. If the best
  hit (as typed, else the densest passage) lies below that, the preview starts
  at the hit's paragraph and fades at the top too.
- Keep `SearchGuide.tsx` and `docs/agents/search-bar.md` in sync.

## Notes view

- Fourth `View` (`'notes'`), placed below Calendar in the view switch.
- Shows the active semester's notes. Left: list in groups: each course with
  notes (semester order, color dot), then General, then a collapsed Trash.
  Right: the open note.
- Header: two `Select`s, each per device via `lib/storage`, and a "New note"
  button.
  - **Grouping** (default By course): **By course** (the groups above, in
    semester order), **Recent course** (the same groups, the one with the
    newest note by the sort on top; General like any course, the Trash stays
    last), **No groups** (one list; each row has its course's dot, gray for
    General, the course name on hover).
  - **Sort** (default Created): **Created** / **Last edited**, newest first,
    within each group (or the one list).
- The list re-sorts live: with **Last edited**, the note being typed in
  moves to the top of its group (and with **Recent course**, its group to
  the top) at once.
- Editor header: title field (always editable, placeholder when empty), course
  picker (own semester's courses + "No course"), trash button. No Save button.
  The meta line ends with the relevant toggle (a text `!`, not an icon, in a rounded square:
  muted grey when off, yellow on soft yellow when on); a relevant note shows
  a small yellow badge beside its time in the list.
- Cursor: opening a note puts it at the **start**; from content search it stays
  **before** the best hit (no selection), scrolled to center, all hits flash briefly, that one stronger.
- The results row counts the body's matches (from 2). In the note, "7 / 12" stays
  in view; Ctrl+. / Ctrl+, go to the next / previous match from
  the cursor (wrapping, flashing again) until Esc or the note is left.
- Desktop only (mobile is ignored app-wide for now).

## Editor

CodeMirror 6 + `@codemirror/lang-markdown`, lazy-loaded with the Notes view
and the search previews (bare `markdownLanguage`: `markdown()` bundles HTML/CSS/JS),
themed from CSS variables. Live styling: syntax markers dim/hide off the
cursor line.

- In: headings `#`–`###`, bold, italic, strikethrough, inline code, bullet and
  numbered lists with nesting (Enter continues, Tab indents, wrapped lines hang
  under the item's text), `- [ ]`
  clickable checkboxes, links (clickable, open in new tab), blockquotes,
  fenced code (monospace, no highlighting), horizontal rules.
- Ctrl/Cmd+B and Ctrl/Cmd+I toggle `**bold**` and `*italic*` on every
  selection (markers around or just inside it come off, `_` too; outer spaces
  stay outside). A bare cursor gets empty markers to type into; the same key
  again removes them. One undo step.
- Out: LaTeX, tables, images/attachments, embeds, `[[wikilinks]]`, syntax
  highlighting.
- On the cursor's line, a heading's `# ` shows as text in front of it and moves
  it over; `> ` shows in the margin so the text stays put. The pane cuts off
  what sticks out of it: where the margin is too narrow (`--nx-room`: a phone,
  a narrow window) `> `s start at its edge and the text gives way. Nested
  quotes have a bar per level.
- Must be easy to read: test line length, size and contrast in both themes.

## Out of scope

Mobile layout, notes in task import/export (later maybe "export as .md"),
text merge on conflicts, converting the old "notes" tasks (copied by hand).
