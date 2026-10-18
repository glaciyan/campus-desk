# Timetable: lectures and labs

Status: shipped (2026-10-18). Decisions made 2026-10-12.

Differences from the plan below: `LectureKind` also has `exam` and `event`
(single events: a `dates` schedule with one date; an `event` may have no
course), every `Lecture` has a `semesterId` (so course-less events belong to a
semester) and an optional `title`, and `lectureChanges` carry no order in
deltas (so two devices changing different sessions never clash). "From now
on" covers time and room; cancel, move and note are always "this one".

The calendar gets course sessions (lectures and labs) next to task deadlines.
There is no feed: the user enters the timetable by hand and enters changes
(cancelled, delayed, moved, other room) by hand when they happen. No ICS
import or export.

## Data model

All new data lives in `AppData` (encrypted vault) and syncs like everything
else.

### Semester

`Semester` gets the lecture period and holidays:

```ts
type Holiday = { id: string; name: string; start: string; end: string }; // yyyy-mm-dd, inclusive

type Semester = {
  // ...existing fields
  start?: string; // first day of the lecture period
  end?: string;   // last day of the lecture period
  holidays?: Holiday[];
};
```

A holiday hides **every** session on its days, single dates included. A
session that really happens on a holiday can only show if the holiday range
is shortened (accepted for now).

### Lecture (a slot)

```ts
type LectureKind = 'lecture' | 'lab';

type LectureSchedule =
  | {
      type: 'weekly';
      weekday: 1 | 2 | 3 | 4 | 5 | 6 | 7; // Monday = 1
      everyWeeks: 1 | 2;                  // 2 = biweekly; A/B weeks come from `from`
      from: string;                       // required: not every course starts with the semester
      until?: string;                     // default: the semester's `end`
    }
  | { type: 'dates'; dates: string[] };   // single date or an irregular list (labs)

type Lecture = {
  id: string;
  courseId: string; // required: sessions always belong to a course (colour, aliases)
  kind: LectureKind;
  start: string;    // 'HH:MM'
  end: string;
  room: string;
  schedule: LectureSchedule;
};
```

### LectureChange (one occurrence)

```ts
type LectureChange = {
  id: string;
  lectureId: string;
  date: string;       // the occurrence's ORIGINAL date (its identity)
  cancelled?: boolean;
  start?: string;     // new time
  end?: string;
  moveTo?: string;    // new date
  room?: string;
  note?: string;
};
```

An occurrence is identified by `lectureId + original date`, so a change stays
attached even after the session was moved.

### "This one" vs. "from now on"

- **This one:** one `LectureChange`.
- **From now on:** split the slot. The old `Lecture` gets `until` = the day
  before, and a copy with the new values starts `from` that day. Past weeks keep
  their old room/time. For `dates` schedules, the remaining dates move to the
  copy.

### Sync

`lectures` and `lectureChanges` are **top-level, id-keyed arrays** like
`links` (both optional, absent in older vaults). They must not be nested in
`Semester`: `sync.ts` diffs a semester as one entity, so nesting would make a
cancellation conflict with an unrelated course edit on another device.

Extend `VaultDelta`, `diffAppData`, `applyDelta`, the overlap keys and the
history descriptions in `lib/sync.ts`. Deleting a course or semester removes its
lectures and their changes through `undoable()`.

## Occurrences

There is a pure function (e.g. `lib/timetable.ts`) that expands slots into
occurrences for a date range: it applies the schedule, the semester end
default, holidays and changes. Occurrences are computed on the fly and never
stored. Each occurrence carries both the planned and the effective values, so
the UI can show what changed.

## Display

- **Sidebar Agenda:** today's and upcoming sessions next to deadlines.
- **Week view:** new mode of the Calendar view, a time grid with tasks as
  all-day chips on top. Mon–Fri, widened automatically when a session falls
  on a weekend.
- **Month grid:** compact lines (course colour dot, time, short name). Tasks
  have priority: task chips take the rows first, and sessions that do not fit
  go into "+N more".
- **Changes:**
  - cancelled: struck through
  - room: `F 033 (was A 101)`
  - time: `14:15 (+15)`
- **Island:** a folded nudge 30 min before the next session ("DB in 30 min ·
  F 033"; a changed room is highlighted). It only fires while the app is open;
  there is no push.

## Entering data

- **Timetable editor:** a new per-semester pane in `SettingsDialog`: lecture
  period, holidays, and one row per slot (course, kind, schedule, time, room).
  Use the custom `Select` / `DatePicker` controls.
- **Changes:** click a session (week view, Agenda, month day panel) to open a
  popover with Cancel, Time, Date, Room, Note and "this one / from now on". It
  must work on touch.
- **Mutations:** all mutations go through `Workspace`'s `update()`;
  destructive ones go through `undoable()`.
- **Search commands** (`cancel db thu`, `room db F033`, ...) are out of scope
  for now.

## Build order

1. Model, sync integration and occurrence expansion. Verify with a throwaway
   `npx tsx` script.
2. Semester dates and holidays, plus the timetable editor in Settings.
3. Week view and the session popover (changes, splitting).
4. Agenda and the month grid lines.
5. Island nudge (new job kind in `src/jobs`).

When this ships, update the README and the layout section of `AGENTS.md`.
