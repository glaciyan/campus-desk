# Island (background jobs)

Every status, notice, progress or confirmation goes through the island. Two
exceptions stay inline: the lock screen (it has no island) and a dialog's
field errors.

## Model

- A job is `{id, kind, state}` (`jobs/store.ts`). A `JobKind` has
  `view(state, now)` (folded glyph + text, colour, ARIA label, `ticking`,
  `finished`, `expiresAt`, `holds`, `priority`) and an `Expanded` component
  (`state`, `now`, `job.update/end/fold`; shell ≥ 70 px).
- Build expanded content from `jobs/ui.tsx` (`IslandButton(s)`,
  `IslandClock`, `IslandMessage`); a button whose icon could be misread (undo,
  conflict) is `labelled`. App data via `useJobApp()` (tasks, courses,
  openTask, updateTask, retrySync, resolveConflict); persisted jobs store ids
  only. Colors come from `ISLAND` (CSS tokens).
- New job: a kind in `src/jobs`, added to `KINDS`, started from an action, or
  kept alive by app state with `useStatusJob` (sync trouble, conflict).

## Showing a job

`startJob(kind, state, { show })`, or `notify()`:

- `folded`: background work (timers, focus sessions).
- `expanded`: urgent feedback on what the user just did (undo, task created).
- `announce`: things to notice (offline, sync trouble, conflict). Opens when
  nothing is expanded and search is unfocused, folds after `ANNOUNCE_MS`
  unless hovered.

## Behavior

- The front job is the expanded one, else a finished one, else the highest
  `priority`, newest first; the rest are squares beside the bar
  (`bringToFront`).
- Ticks every 250 ms while `ticking`; chimes 3× on `finished` (`nextChime` is
  scheduled ahead in `lib/chime.ts`). Folded finished jobs end after 2.6 s;
  `expiresAt` jobs end unless hovered.
- A `holds` view (ringing timer) keeps the island open (`foldIsland()`
  refuses); other expanded starts queue (`queuedAt`, `waited`).
- Jobs persist per account in sessionStorage unless `ephemeral`. Focusing
  search folds the island; expanding closes the panel.

## Motion

CSS transitions on `.island--open/--pressed/--expanded/--folding` (grow
springs, shrink doesn't). Front changes go through `handoff` (shrink with old
content, grow with new); squares keep order (`arrange`) and shrink in place
(`gone`); a takeover of an open island uses `swap`. Content in an open shell
changes only through these.

## Undo instead of confirm

Destructive changes go through `undoable()`: apply, then `notifyUndo` with
`diffAppData(after, before)` (restored by `applyDelta`). `window.confirm` is
only for the irreversible (account deletion, signing out with unsynced
edits). Deleting one task from the Large Task is the exception: holding its
`HoldButton` confirms it, and it has no undo.
