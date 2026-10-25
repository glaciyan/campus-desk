# Drag and drop: analysis and rewrite plan

Status: shipped. Covers the Kanban board (`Board`, `Column`, `TaskCard`) and the
calendar (`CalendarView`). Library stays `@dnd-kit/core` 6.3 + `@dnd-kit/sortable`
10 (see "Library" at the end). The analysis and plan below are kept as
written; "Shipped" says how each problem was fixed and where the code differs
from the plan.

## Shipped

| # | Problem | Fix |
|---|---------|-----|
| 1 | Esc / drop outside kept a cross-column move | `Board` previews in local `lists`; AppData changes only in `onDragEnd` → `onPlace` → `ops.placeTask`. Cancel or no `over` clears the preview. |
| 2 | Two placement models, `justMovedRef` | One hit test that returns the slot (below), one data op. The column is chosen by the point inside fixed lanes, so a move can't flip the target back: `justMovedRef` is gone. |
| 3 | Confetti missed / aimed at the overlay | Fired by `Workspace.placeTask` whenever the status becomes Done, after `DROP_MS`, aimed at `[data-task-id]:not(.card--overlay)`. |
| 4 | Touch | `MouseSensor` + `TouchSensor` (200 ms hold, 6 px tolerance); no `touch-action: none` anywhere in the board or calendar, so swipes scroll. |
| 5 | No keyboard path | `KeyboardSensor`: Space lifts, arrows move (board: slot / column; calendar: day / week, Page Up/Down month, Delete → No deadline), Space or Enter drops, Esc cancels. Enter on a resting card opens it (`openOnEnter`). |
| 6 | English, wrong screen-reader text | `messages/dnd.ts` (en + de): instructions per view, pick-up / over / drop / cancel announcements with column and position or date, translated `aria-roledescription`. |
| 7 | Small, uneven targets | Columns sit in full-height `.board__lane`s (the visible box keeps its height), widened by half the column gap; the slot is "how many other cards have their middle above the point". |
| 8 | Collapsed columns swallowed cards | Resting `DWELL_MS` opens a collapsed column until the drop (no layout shift under the pointer); a card dropped there keeps it open. A quick drop onto a rail goes through `undoable()`: "Moved to Old" + Undo. |
| 9 | Faded duplicate placeholder | `.card-slot--dragging`: a dashed outline in the target column's form; the overlay switches compact ↔ full with the column. |
| 10 | Calendar dead ends | Month arrows are drop targets that turn the month while held over (repeating); a "No deadline" target appears in the day panel during a drag; drops out of sight (behind "+N more", or no deadline) raise the undo island. |
| 11 | Every crossing re-rendered the app | Preview state is local to `Board`; `Column` and `CardView` are memoised. |

Differences from the plan:

- **Hit test.** Not `closestCenter` but slot counting, reported the way the
  sortable reads `over` (its own column: the card whose place it takes; another
  column: the card it goes before, or the column for the end). `closestCenter`
  and a before/after rule disagreed with the sortable's "take its place" right
  after a crossing, which put a card dropped below a neighbour above it.
- **Overlay width** stays the lifted card's (dnd-kit fixes it); only its form and
  height follow the target column.
- **"+N more" opening on hover** was dropped: the day panel already lists every
  task of a day and its cards drag, and a drop into a full cell now announces
  itself with Undo.
- **Calendar ids.** The dragged task is read from the draggable's id
  (`chip:<id>`), not dnd-kit's `data`: turning the month unmounts the source
  chip mid-drag and its `data` goes with it.

Verified in Chromium against `VITE_LOCAL_ONLY=true pnpm dev` with mouse, CDP
touch events and the keyboard (en and de); the same checks on the old code
reproduced problems 1, 2, 4 and 7.

## How it works today

**Board.** One `DndContext` with a `PointerSensor` (6 px distance) and
`closestCorners`. Every column is a `useDroppable({ id: status })` holding a
`SortableContext`, and every card is a `useSortable` slot; a `DragOverlay`
renders the lifted `CardView`.

- `onDragOver`: when the hovered container differs from the card's current
  status, `onMove` → `Workspace.moveTask` → `update(ops.moveTask)` changes the
  status **in AppData**, live, on every column crossing. `justMovedRef` makes
  the dragged card its own collision target for one frame so the re-layout
  doesn't bounce it back ("maximum update depth").
- `onDragEnd`: within one column, `onReorder` → `ops.reorderTask` (array move
  in the global `tasks` order). Confetti fires if the drop column is Done.
- `onDraggingChange` → `useVaultSync.setDragging` pauses autosave and pull
  while the gesture runs, so the live moves collapse into one write.

**Calendar.** A separate `DndContext`, `pointerWithin`, `useDraggable` chips
(grid) and cards (day panel), `useDroppable` day cells. On drop the deadline
changes through `onMoveDeadline` → `ops.patchTasks`.

## Problems

### Correctness

1. **Cancel doesn't undo a cross-column move.** `PointerSensor` cancels on
   Esc, but by then `moveTask` has already written the new status into
   AppData. `onDragCancel` only clears UI state, so the card stays in the
   column it passed over and is saved there once autosave resumes. Dropping
   outside every droppable does the same thing.
2. **Two placement models in one gesture.** Crossing columns mutates the data
   right away (insertion point frozen by `isBelowOverItem` at the moment of
   crossing). Moving within a column is a sortable transform that only
   becomes data on drop. Moving inside the new column after a crossing
   therefore depends on `onReorder` against a list that was itself changed
   mid-drag. The `justMovedRef` one-frame guard exists only because the data
   changes under the collision detector.
3. **Confetti can miss.** It fires only when `over` is a Done item. A card
   moved into Done and then dropped outside every target changes status with
   no confetti. `fireConfettiAtCard` also queries the first
   `[data-task-id]`, which can be the overlay during the drop animation.

### Input

4. **Touch is effectively broken on the board.** `.card-slot`/`.card` have no
   `touch-action`, so on phones the browser takes the gesture as a scroll and
   fires `pointercancel` before the 6 px threshold. In the calendar it's the
   other way round: chips and panel cards are `touch-action: none`, so
   swiping on them can't scroll the month or the panel.
5. **No keyboard path.** There is no `KeyboardSensor`. Board slots still get
   `useSortable`'s `attributes` (`role="button"`, `tabIndex=0`,
   `aria-roledescription="sortable"`), so they're focusable but Enter/Space
   do nothing: they don't drag, and they don't open the task (the click
   handler sits on the inner `<article>`). The calendar draggables can't be
   focused at all.
6. **Screen-reader text is English and wrong.** dnd-kit's default hidden
   instructions ("press space or enter to pick up…") and live-region
   announcements are rendered untranslated and describe keys that don't
   work.

### Targeting and feedback

7. **Small, uneven drop zones.** `.board` uses `align-items: flex-start`, so
   a column is only as tall as its cards (min 220 px). Dropping below a short
   column hits nothing. `closestCorners` against tall, unequal columns and
   the narrower, offset Backlog tray can pick a card in the neighbouring
   column when the pointer is clearly over another one.
8. **Collapsed columns swallow cards silently.** A collapsed rail (Old is
   collapsed by default) is a droppable without a `SortableContext`. Hovering
   it moves the card in live, the placeholder disappears, and on drop the
   only feedback is a count change.
9. **Placeholder is a faded duplicate** (`opacity: 0.4`), which reads as a
   disabled card rather than "it lands here", especially next to the compact
   Backlog cards.
10. **Calendar dead ends.** You can't drag into another month (no flip on
    hover), can't remove a deadline by dragging, can't grab tasks hidden
    behind "+N more" from the grid, and a drop into a hidden slot or another
    month gives no confirmation.

### Cost

11. Every live crossing calls `setData` at the `useVaultSync` level, which
    re-renders all of `App`/`Workspace`; `CardView` isn't memoised, so every
    card on the board re-renders on each crossing as well.

## Goals

- A drag is a **preview**. AppData changes **once**, on drop, as one update
  (one delta, one history entry). Esc or a drop outside every target restores
  exactly what was there.
- One placement model and one data op for every board drop.
- Works with mouse, touch (long-press, page still scrolls) and keyboard, and
  is announced in the UI language.
- Every drop says where the card went, even when the target is collapsed or
  off screen.
- Board and calendar share sensors, sounds, announcements and the sync pause.

## Design

### Shared infrastructure: `src/lib/dnd.ts`

- `useDragSensors()`: `MouseSensor` (distance 4), `TouchSensor` (delay 200 ms,
  tolerance 6, so a swipe still scrolls) and `KeyboardSensor` with
  `keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] }`.
  Space picks up, so Enter is free to open the task (see below).
- `useDragSession({ onDraggingChange })`: wraps start/end/cancel with
  `cardSound('pick'|'drop')`, `primeCardSounds` and the sync pause, so neither
  view repeats them.
- `dragAccessibility(describe)`: translated `announcements` +
  `screenReaderInstructions` built from `t()`, read lazily so a language
  switch applies (AGENTS "Re-render").
- New message area `src/i18n/messages/dnd.ts` (en + de) added to
  `catalog.ts`: picked up / moved to {status}, position {n} of {count} /
  dropped / cancelled; calendar: moved to {date}; instructions.

### Board

**Local preview state.** `Board` keeps `preview: Record<Status, string[]> | null`
(ordered task ids per column) for the length of a drag, which is the
multi-container sortable pattern:

- `onDragStart`: snapshot `byStatus` ids into `preview`.
- `onDragOver`: move the id inside `preview` (between columns or within one).
  This is plain local state, so there's no `update()`, no `justMovedRef` and
  no App re-render.
- `onDragEnd`: read the card's final column and its successor in `preview`,
  then call **one** `onPlace(taskId, status, beforeId | null)`, and clear
  `preview`.
- `onDragCancel` / no `over`: clear `preview`, call nothing.
- If the dragged task disappears from `tasks` mid-drag (it shouldn't, since
  pull is paused, but a TaskSheet or undo could still change it), cancel.

Columns render from `preview ?? byStatus`. Unknown statuses still fall back to
To do.

**One data op.** `ops.placeTask(d, taskId, status, beforeId)` in
`lib/dataOps.ts` replaces `moveTask` + `reorderTask`. It sets the status and
puts the task directly before `beforeId` in the global array, or after the
last task of `status` when `beforeId` is null, so other semesters' tasks and
other columns keep their relative order. `pullTask` and `appendTask` reuse it.
`Workspace` exposes it as `placeTask`; `Board`'s `onMove`/`onReorder` props
merge into `onPlace`.

**Collision.** A custom `CollisionDetection`:
1. `pointerWithin` against **column** droppables (keyboard: `rectIntersection`
   of the overlay) decides the column, so the pointer's column always wins
   over a nearer card corner in the next one.
2. Within that column, `closestCenter` against its cards; below the last card
   the target is the column itself, which means "end".
3. Collapsed rails are column targets with no cards.

**Taller targets.** The droppable is the whole column, stretched to the board's
height (`.board` → `align-items: stretch`, with the visible column box
unchanged via an inner wrapper, or a `::after` drop area under the list), so
the space below a short column counts as "end of column".

**Keyboard.** Slots keep `attributes`; Enter opens the task (an `onKeyDown` on
the slot calling `onEdit`), Space lifts it. Arrows: up/down move within the
column (`sortableKeyboardCoordinates`), left/right jump to the neighbouring
column's matching position (a custom coordinate getter over `preview`, not
pixel nudging), Space drops, Esc cancels.

**Feedback.**
- Placeholder: an outline in the **target** column's form (compact in
  Backlog, full elsewhere), dashed `--focus-border` and a faint fill, instead
  of a 0.4-opacity copy. New CSS class `card-slot--placeholder`, colours from
  variables.
- Target column: the existing `column--over` outline plus a live count
  (`preview` length) in the header.
- Collapsed rail as a target: highlighted, and after ~600 ms of hover it
  expands temporarily (re-collapses after the drop unless the user opened it).
- A drop whose result isn't visible (a collapsed column) raises the existing
  `undo` island (`notifyUndo` with `diffAppData`), e.g. "Moved to Old" + Undo.
  Visible drops stay silent: moving a card isn't destructive.
- Confetti: fired from `onDragEnd` whenever the final status is Done and the
  start status wasn't, aimed at the slot (`.app__main .card-slot
  [data-task-id]`), not the overlay, after the drop animation
  (`dropAnimation.sideEffects` / its duration).
- Overlay: keep the lift (scale/tilt/shadow); switch it to the target's form
  (compact ↔ full) and size it explicitly, since dnd-kit fixes the overlay box
  to the lifted card.

**Performance.** `memo(CardView)`; stable `onEdit`/`onPull` callbacks in
`Workspace` (`useCallback` or a ref-backed handler); `Column` memoised on its id
list. A drag then re-renders only `Board`, the two affected columns and the
moving slots.

### Calendar

- Same sensors, session, announcements and placeholder language as the board.
- Keyboard: arrows move the target **by day / week** through a coordinate
  getter that steps over day keys; PageUp/PageDown flip the month.
- **Month flip while dragging**: hovering the prev/next buttons (or the grid's
  left/right edge) for ~600 ms changes month; the day cells are re-measured.
- **"No deadline" target**: appears in the day panel during a drag; dropping
  there sets `deadline: ''`.
- "+N more" opens the day panel on hover during a drag, so hidden tasks stay
  reachable as drop neighbours, and the panel cards stay draggable.
- Drops into another month or a hidden slot raise the undo island ("Moved to
  Fri 31 Oct"). Visible ones stay silent.
- Panel and grid lose `touch-action: none` (the touch delay replaces it).

### Sync

Unchanged contract: `onDraggingChange` still pauses autosave and pull for the
gesture. A drop is now a single `update()`, so the debounce merges nothing
and the history shows one move. `persistLocal()` before push stays as is.

## Phases

Each phase ships on its own (preview deploy, browser check) and leaves the app
working.

1. **Correctness core.** `ops.placeTask`; Board preview state; one `onPlace`
   on drop; cancel/outside restores; custom collision; tall drop zones. Remove
   `justMovedRef`, `moveTask`/`reorderTask` (callers moved to `placeTask`).
2. **Input + accessibility.** `lib/dnd.ts` sensors (mouse/touch/keyboard),
   Enter-to-open, cross-column keyboard moves, `messages/dnd.ts` (en + de),
   `touch-action` fixes.
3. **Feedback.** Placeholder outline, live counts, collapsed-rail hover-expand,
   undo island for hidden drops, confetti timing, overlay form switch, memoised
   cards.
4. **Calendar.** Port to the shared hooks; keyboard by day/week; month flip;
   "No deadline" target; hidden-drop undo.
5. **Docs.** README feature list (touch, keyboard), AGENTS.md layout
   (`lib/dnd.ts`, `messages/dnd.ts`), this note marked shipped.

## Verification

No test runner, so:

- `pnpm typecheck` and `pnpm build` each phase.
- Throwaway `npx tsx` script for `ops.placeTask`: reorder up/down, cross
  column to a neighbour and to the end, other semesters' tasks interleaved,
  unknown status, missing `beforeId`, no-op returns the same object.
- Playwright (pre-installed Chromium) against `VITE_LOCAL_ONLY=true pnpm dev`:
  - mouse: reorder; cross column; Esc after crossing (data unchanged);
    drop outside (unchanged); drop below a short column (end); drop on the
    collapsed Old rail (undo island, Undo restores); Done confetti.
  - touch (`hasTouch` context): swipe scrolls the board and the calendar;
    long-press drags.
  - keyboard: Tab to a card, Enter opens the sheet, Space + arrows +
    Space moves it, Esc cancels; live-region text in en and de.
  - calendar: drop on a day, flip month mid-drag, "No deadline", hidden drop
    undo.
  - Check that the vault history has one entry per drop (`HistoryDialog`).
- Both languages and both themes for the new island texts (≤ ~9 chars on lobes)
  and the placeholder colours.

## Library

Stay on `@dnd-kit/core` 6.3 + `@dnd-kit/sortable` 10: everything above is
supported there (multi-container sortable, custom collision, keyboard
coordinate getters, `dropAnimation` side effects, `accessibility` props). The
newer `@dnd-kit/react` is a different API and still pre-1.0; moving to it
would be a second rewrite with no UX gain for this plan. No new packages.

## Later (out of scope)

- Drag a card onto a sidebar course to change its course.
- Multi-select drag (shift-click several cards, move together).
- Drag onto the Today panel to set the deadline to today.
