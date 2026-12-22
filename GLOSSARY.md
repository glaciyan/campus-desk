# Campus Desk

A university todo app: one person's tasks, courses and semesters on a Kanban
board, kept in a private vault that only their own password can open.

## Planning

**Task**:
One thing to do, with a title, an optional description, deadline and course,
and exactly one status.
_Avoid_: Todo, item, assignment

**Subtask**:
A checklist entry inside a task; it is open or done, independently of the
task's status.
_Avoid_: Checklist item, step

**Status**:
Where a task currently stands: Backlog, To do, Doing Today, Done or Old.
_Avoid_: State, column (when meaning the value)

**Open task**:
A task that still needs doing: in the Backlog, To do or Doing Today (not Done,
not Old).
_Avoid_: Active, pending, unfinished

**Deadline**:
The day a task is due. A task may have none.
_Avoid_: Due date, date

**Overdue / Due soon**:
A task past its deadline, or due within the next 3 days; both are highlighted.
_Avoid_: Late, urgent

**Course**:
A university course within a semester, with a name and a color; a task can
belong to at most one.
_Avoid_: Subject, class, module

**Semester**:
A term that groups courses; exactly one is the active semester at a time.
_Avoid_: Term

**Active semester**:
The semester the app currently shows courses, links and tasks for.

## Notes

**Note**:
Free-form formatted writing kept for later, with an optional title. It
belongs to exactly one semester and to at most one of its courses; a note
without a course is a general note about that semester's university work.
Notes are not tasks: they have no status, deadline or subtasks.
_Avoid_: Memo, page, document

**Notes view**:
The view for browsing, reading and writing the active semester's notes.

**Relevant note**:
A note the user marked with the "!" toggle as one to look at again from time
to time. Purely visual: it changes no order, grouping or search, and marking
it is not an edit.
_Avoid_: Starred, favourite, pinned (pinned is the pinned course)

**Trash**:
Where deleted notes wait until the user restores them or deletes them
permanently; they never leave it on their own.
_Avoid_: Bin, deleted, archive

## Board

**Board**:
The Kanban view: one column per status, cards moved by drag and drop.
_Avoid_: Kanban, desk

**Column**:
The place on the board that shows all tasks with one status.
_Avoid_: Lane, list

**Card**:
A task as shown on the board, calendar or agenda.
_Avoid_: Tile, ticket

**Backlog**:
The status for tasks that are real but not now, shown as a narrow tray left
of To do. Tasks never leave it on their own; the user pulls them.
_Avoid_: Someday, later list

**Doing Today**:
The status for tasks the user has picked to work on today.
_Avoid_: In progress, doing, active

**Old**:
The status for tasks that are no longer relevant but kept; they lose deadline
highlighting and their column starts collapsed.
_Avoid_: Archive, archived

**Large Task**:
A task opened from its card into the large view where every part of it is
edited in place.
_Avoid_: Task sheet, open task, task detail

**Pull**:
Moving a task from the Backlog back to To do.

**Declutter**:
Sending every undated task, and every one due more than two weeks out, from
To do to the Backlog in one step.

**Agenda**:
The sidebar list of overdue tasks, tasks due today and Doing Today tasks. On
the phone version it is a view of its own and continues with every later
deadline.
_Avoid_: Today panel

**Calendar view**:
The view that places tasks on the days of their deadlines.

**Phone version**:
The layout small touch screens get instead of the sidebar and board: Agenda,
Tasks, Notes and Mensa as tabs, one list at a time.
_Avoid_: Mobile app

## Search bar

**Search bar**:
The command line at the top of the app: it finds things and runs every user
action.
_Avoid_: Omnibox, command palette, spotlight

**Command**:
An action typed into the search bar by its word (`task`, `done`, `move`,
`timer`, …), in English or German.
_Avoid_: Verb, action (in the bar)

**Pill**:
A finished piece of input in the search bar: a command, course, task, date or
text.
_Avoid_: Chip, token, tag

**Slot**:
The open argument of a command the cursor is in, waiting for a value.
_Avoid_: Field, input

**Quick answer**:
A computed result shown after the typed text, such as arithmetic or days
until a date.
_Avoid_: Calc, instant answer

**Pinned course**:
A course placed at the start of the bar (`@course`), limiting results and new
tasks to it.
_Avoid_: Course scope, filter

## Island

**Island**:
The black shell behind the search bar where background jobs show their status
and controls.
_Avoid_: Toast, banner, notification, popup

**Job**:
One thing living in the island: a timer, a focus session, a notice, an undo
offer, sync trouble or a conflict.
_Avoid_: Activity, process

**Square**:
A job that is running but not in front, shown as a small square beside the
bar; clicking it brings the job into the island.
_Avoid_: Bubble, badge

**Notice**:
A short-lived job that tells the user something happened.
_Avoid_: Toast, alert, message

## Links and Mensa

**Link**:
A saved URL the search bar can open, either global or belonging to one
semester.
_Avoid_: Quick link, bookmark, shortcut

**Moodle id**:
The number that ties a course to its Moodle course page; it makes the course
openable like a link.

**Mensa**:
The university canteen menu: the dishes per day, with diet, prices and
allergens.
_Avoid_: Menu, food

**Canteen**:
One Mensa location whose menu is shown (HTWG or Giessberg); chosen per device.

## Accounts and sync

**Account**:
A user's identity on the server, opened by username and password; it owns
exactly one vault.
_Avoid_: User, profile, login

**Vault**:
All of an account's data (tasks, courses, semesters, links), encrypted so
only the password can open it.
_Avoid_: Database, store, workspace
