# Backlog: a side tray for "not now" tasks

Status: implemented. Mockup: the "Backlog design" canvas (board + detail
states).

A long To do column is daunting. The backlog is where tasks go when they are
real but not this week's problem: it sits to the **left** of To do, off the
desk, and shows its cards **compact** (one line each). Nothing moves in or out
on its own: you push cards there and pull them back.

## Data model

A new status, not a flag:

```ts
export type Status = 'backlog' | 'todo' | 'in_progress' | 'done' | 'old';
export const STATUSES: Status[] = ['backlog', 'todo', 'in_progress', 'done', 'old'];
// STATUS_LABELS.backlog = 'Backlog', STATUS_COLORS.backlog / --status-backlog
```

A status keeps one place per task (a card is either in the backlog or on the
desk), works with drag & drop, the status `Select` in `TaskDialog`, history
descriptions and the per-entity sync diff without new code paths. No
migration: existing vaults just have no backlog tasks.

**Old clients:** `Board` does `byStatus.get(t.status)!.push(...)`, so a stale
tab would crash on a `backlog` task. Make `Board` (and any other
`STATUSES`-keyed map) treat an unknown status as `todo` in this release, so
the next status addition can't do the same.

## Board

- **Column.** `Column` gets a `compact` variant for `backlog`: 262 px wide
  (others are 310), recessed background (`--panel` mixed into `--bg`), dashed
  border, muted header, sits 10 px lower. Header: dot, name, count, "Sort by
  deadline", collapse. The footer button reads "Add to backlog".
- **Compact card** (`TaskCard` with `compact`): 34 px, one row. Course colour
  dot (neutral when there is no course), title on one line with an ellipsis,
  short date (`21 Oct`) on the right. No description, no course name, no
  deadline strip. Drag and click-to-edit work like a normal card. The drag
  overlay keeps the form of the card it lifted (dnd-kit fixes its box); the
  placeholder in the target column shows the full card.
- **Deadline state** stays visible but small: due soon makes the date amber
  with an amber edge, overdue makes it red. No full-card tint.
- **Pull button.** On hover/focus the date gives way to a "To do →" button that
  moves the card to the end of To do (plain `update()`, it's not
  destructive).
- **Collapsed rail** like Old, plus a small amber/red counter for due-soon /
  overdue backlog cards so a shut tray can't hide a deadline. Expanded by
  default. Cards can be dropped on the rail.

## Getting cards in and out

- Drag & drop between any columns (existing `onMove`).
- **To do column action** "Send undated and later than 2 weeks to
  Backlog". This is the declutter button. It goes through `undoable()`
  ("Moved 11 tasks to Backlog · Undo") and only touches the active semester,
  like "Move all Done here".
- Status `Select` in the task dialog.
- **Search:**
  - new `backlog` command (aliases `later`, `someday`): `[backlog] [task]`,
    built with `statusCommand` in `search/commands/status.tsx`; accepts open
    tasks (todo, doing).
  - `reopen` also accepts backlog tasks, with the new alias `pull` ("Move to
    To do").
  - `focus` accepts backlog tasks (moves them to Doing Today like todo ones);
    `move` (deadline) and `done` accept them too.
  - `counts`: `backlog` / `later` / `someday`; `open` now includes the backlog.
- **Import/export:** aliases `backlog`, `later`, `someday` in
  `STATUS_ALIASES`; `STATUS_TOKEN.backlog = 'backlog'`. Update the README
  format section.

## Deadlines and the rest of the app

- `deadlineState()` is unchanged (backlog is open, so it can be soon/overdue).
- **Overdue nudge** (`jobs/overdue.tsx`) includes backlog tasks, marked
  "· backlog", with a pull-to-To-do button (undoable) next to the
  existing "move overdue to tomorrow". There is **no** automatic pull: two
  devices doing it on unlock would race into an overlap conflict, and silent
  moves are what this feature is meant to avoid.
- **Agenda** (`TodayPanel`): unchanged rules (overdue, due today, Doing
  Today), so a backlog task only appears there once it's urgent.
- **Calendar view:** backlog tasks show at 60 % opacity.
- **Table sort** (`lib/sort.ts`): todo/doing, then backlog, then done, then old.

## Out of scope

- Auto-pulling by deadline, WIP limits, a separate backlog view or priority
  ordering. Sorting by deadline and manual order are enough for now.

## Build order

1. Status + labels/colours/CSS var, the unknown-status fallback, sort, import/export.
2. Compact column + card, collapsed rail counter, pull button.
3. To do "send to backlog" action (undoable).
4. Search: `backlog` command, `pull` alias, accept lists, counts. Update
   `SearchGuide.tsx`, `sources/help.tsx` and the README.
5. Overdue nudge pull button; calendar dimming.

When this ships, update the README features list and `AGENTS.md` (data model
conventions: `backlog` is open but off the desk).
