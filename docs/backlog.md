# Backlog: a side tray for "not now" tasks

Status: shipped. Behavior is documented in the README and `AGENTS.md`; this
note keeps the decisions the code doesn't explain.

- **A status, not a flag** (`backlog` in `STATUSES`): a task has one place, and
  drag & drop, the status select, history descriptions and the sync diff work
  without new code paths. No migration.
- **Unknown statuses fall back to To do** in `Board` (and any `STATUSES`-keyed
  map), so a stale tab can't crash on a status a newer client added.
- **No automatic pull by deadline.** Two devices doing it on unlock would race
  into an overlap conflict, and silent moves are what the backlog avoids. The
  user pulls: card button, `pull` command, the overdue nudge (undoable).
- **Deadlines stay visible but small** on compact cards (amber/red date and
  edge, no card tint); the collapsed rail counts due-soon/overdue cards so a
  shut tray can't hide a deadline.
- **Declutter** ("Send undated and later than 2 weeks to Backlog") goes
  through `undoable()` and only touches the active semester.
- **Agenda unchanged**: a backlog task shows there only once it is urgent.
  Calendar dims backlog tasks (60 %).
- **Out of scope:** auto-pull, WIP limits, a separate backlog view, priority
  ordering.
