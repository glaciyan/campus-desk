# Campus Desk

University todo app with an Airtable-inspired Kanban board (To do / Doing Today /
Done), drag & drop, semester-based course management, deadline highlighting,
light and dark themes in cool or warm colors, a command-style search bar, calendar view, the
canteen menu, confetti when a task is completed,
and multi-user accounts with end-to-end encrypted, tamper-evident sync to a
Cloudflare Worker backed by D1.

## Stack

- Vite + React 19 + TypeScript
- @dnd-kit for drag & drop, canvas-confetti for the done animation
- WebCrypto for E2EE: password -> PBKDF2-SHA256 (600k) -> HKDF split into an
  auth key and a key-encryption key; data is AES-256-GCM, every write is
  Ed25519-signed and hash-chained
- Cloudflare Worker + D1 for accounts and encrypted vaults (server sees only
  ciphertext, peppered auth verifiers and public signing keys)

## Run locally

```sh
pnpm install

# 1. Start the worker (needs the D1 migrations applied once)
cp .dev.vars.example .dev.vars   # SERVER_SECRET, INVITE_CODES (dev-invite)
pnpm db:migrate:local
pnpm dev:worker          # serves the API on http://localhost:8787

# 2. Start the frontend (in a second terminal)
pnpm dev                 # http://localhost:5173, proxies /api to the worker
```

Create an account on the sign-up screen with the invite code from
`.dev.vars`. Building with `VITE_LOCAL_ONLY=true` produces an offline-only app:
accounts are device profiles and nothing is sent anywhere.

## Scripts

| Command                  | Purpose                                |
| ------------------------ | -------------------------------------- |
| `pnpm dev`               | Frontend dev server                    |
| `pnpm dev:worker`        | Worker dev server (wrangler)           |
| `pnpm db:migrate:local`  | Apply D1 migrations locally            |
| `pnpm db:migrate:remote` | Apply D1 migrations to production      |
| `pnpm deploy`            | Deploy the worker                      |
| `pnpm build`             | Production frontend build to dist/      |
| `pnpm typecheck`         | TypeScript check of app and tests      |
| `pnpm test`              | Worker, UI and build tests (Vitest)    |

## Features

**Board**

- Kanban board with drag & drop and animated card movement; columns Backlog,
  To do, Doing Today, Done and Old.
- Backlog: a narrow tray left of To do for tasks that are real but not now.
  Cards are one line (course dot, title, date) with a "To do" button on hover.
  To do's header action sends undated tasks and ones due in over 2 weeks there
  (with undo). Tasks leave only when pulled; due-soon and overdue ones turn
  amber/red, also on the collapsed rail.
- Large Task: clicking a card grows it into an editable version of itself;
  every part edits in place and saves at once. Delete is a hold-down button
  (a quick click only says so) that then asks for a reason, with no undo.
- Tasks have a title, description (inline markdown: bold, italic, code,
  links), deadline, status and optional course. Overdue is red, due within 3
  days amber.
- Subtasks: a checklist inside a task; checked ones slide into a Done
  section. Cards show progress (`2/5`); finishing all never moves the task.
- New tasks come from the search bar (`task`); a column's or calendar day's
  "Add task" opens it preset to that column or day.

**Around the board**

- Sidebar with the Agenda (overdue, due today and Doing Today tasks) and
  today's Mensa menu. Drag its right edge to resize it (200–360 px) or, past
  the minimum, to collapse it to an icon rail; open the
  rail with a click anywhere on it, Ctrl/Cmd+B or `sidebar`. Width and
  state are remembered per device.
- Light/dark theme, each in cool (blue) or warm (clay) colors.
- Search bar (`/` or Ctrl/Cmd+K) that finds links, courses, tasks and Mensa
  dishes and runs every action; see [Search bar](#search-bar).
- Calendar view (tasks by deadline) and Mensa view (HTWG or Giessberg menu,
  chosen per device: week strip with diet dots, a diet filter that dims days
  without a match, student prices, allergen codes on demand).
- Semesters with course lists, course colors and Moodle ids, plus links
  (global or per semester; tags act as aliases), all in one settings dialog.
- English and German (**Settings → General → Language**, also on the sign-in
  screen); see [Languages](#languages).

**On a phone**

Small touch screens get a simplified layout; a desktop window of any width
keeps the full one.

- Tabs at the bottom: Agenda (overdue, today, tomorrow, next 7 days, later),
  Tasks (one status at a time), Notes, Mensa, and More (theme, settings,
  history, account, lock).
- Tap a task's circle to finish it (with Undo), the arrow to pick it for
  Doing Today (or pull it from the Backlog), or the task itself to open the Large Task full screen.
- **+** opens the search bar on `task` (or `note`), like the desktop's "Add
  task". The arrow in the bar does what Tab does, suggestions are tapped, and
  the preview's check mark creates it. The island works as on the
  desktop.
- Left to the desktop: dragging cards, the month grid, and the columns' bulk
  actions (sort, declutter, archive).

**Accounts and sync**

- Invite-only sign-up, one encrypted vault per account. The password never
  leaves the browser; vault keys are cached in sessionStorage so reloads are
  silent, and Lock clears them. Known accounts unlock offline.
- Account dialog: change password (re-wraps the keys, signs out other
  devices), sign out (removes the local copy), delete the account.
- Tamper resistance: writes need a session and a signature from a key only
  the password unlocks; the server rejects unsigned, replayed or out-of-order
  entries, and clients reject anything that fails verification or rolls the
  chain back.
- Offline: the app keeps working from the local encrypted cache, and unsynced
  edits survive reloads.
- Multi-device: tab switches flush unsaved edits (keepalive request); focus
  pulls the server version. When device and server both diverged, the island
  shows a conflict with an explicit choice (keep mine / load theirs).
- Version history: 30 days or the last 10 snapshots, browsable with change
  descriptions; restoring saves the old state as a new change.

## Languages

The interface is available in English and German. `src/i18n` holds the
catalog (`messages/<area>.ts`, one `defineMessages({ en }, { de })` per area,
so a missing translation fails `pnpm typecheck`) and `t()` / `rich()`; the
choice lives in localStorage (`study-kanban.lang`). Plurals are
`{ one, other }` messages with a `{count}` parameter. Dates and numbers use
`en-GB` or `de-DE` through `locale()`.

What you *type* does not depend on the interface language: search commands
(`task` / `aufgabe`, `done` / `erledigt`, `move` / `verschieben`, `timer`,
`focus` / `fokus`, …), their count and app keywords, dates (`morgen`,
`16. okt`), durations (`25 min`, `90 sek`) and import status words
(`erledigt`) are understood in both languages at all times. The interface
language only decides which words are shown, suggested and completed.

The seed data of a new account is created in the language it signs up in.
Everything else (courses, task titles, …) is the user's own text and is never
translated.

## Search bar

Press `/` or Ctrl/Cmd+K (not while a dialog is open: the bar sleeps behind it). With nothing typed it lists the links of the
active semester. Type `?` (or press **Help** in the panel) for a clickable cheat
sheet, and open the full **Search guide** from there.

| Type                                   | Result                                                        |
| -------------------------------------- | ------------------------------------------------------------- |
| any words                              | app commands, links, Moodle courses, courses, tasks, notes by title (fuzzy, any order) |
| `mensa [day] [diet] [text]`            | dishes of the chosen canteen, e.g. `mensa fri vegan curry`    |
| `giessberg`, `htwg`                    | switch the canteen and open the Mensa view                    |
| `task Title ⇥ course ⇥ date`           | creates a To do task: `task Read ch 5` Tab `db` Tab `fri` (a column's "Add task" opens it for that column, a calendar day's with its date) |
| `done` / `doing` / `reopen` + task     | changes the status of the best matching task                  |
| `backlog` / `later` + task, `pull` + task | moves a task to the Backlog, or from it back to To do      |
| `move` / `postpone` + task ⇥ date      | `move tutorial` Tab `friday`, `postpone tutorial` Tab `by 2 days` |
| `note` + course ⇥ title                | creates a note, both optional: `note` + Enter (blank), `note Lecture 3`, `note @databases Lecture 3` |
| `notes` + text                         | searches note titles and text (forgives typos), previewing the match; `notes` + Enter opens the Notes view |
| `timer 25` / `timer 1h30 ⇥ label`      | countdown in the island that grows out of the bar; click it for pause / stop |
| `focus` / `pomodoro` + task ⇥ work ⇥ pause | pomodoro on a task, cycling work and pause (25 and 5 min default); mark it done from the island |
| `@course`                              | pins a course: results and new tasks and notes are limited to it        |
| `calendar`, `dark`, `warm`, `sidebar`, `lock`, … | app commands (German: `kalender`, `dunkel`, `kühl`, `seitenleiste`, `sperren`, …) |
| `2*(3+4)`, `days until 24 dec`         | quick answers, shown as a gray tag after the text             |
| `overdue`, `today`, `this week`, `done` | task counts, with the matching tasks listed                  |

Every command also has German words: `aufgabe`, `erledigt` / `fertig`,
`starten` / `anfangen`, `öffnen` / `holen`, `später`, `verschieben` / `verlegen`,
`notiz`, `notizen`, `timer` / `wecker`, `fokus`; the count words `überfällig`, `heute`, `woche`,
`offen`, `läuft`, `erledigt`, `archiv`; and date math such as `tage bis 24.12.`
or `in 3 wochen`.

**Commands and slots.** A command word followed by a space (`task `, `done `,
`move `, `timer `) becomes a pill (and its icon replaces the search icon), and its first argument opens as a slot: a tinted box
with the cursor inside and a placeholder while empty. Tab fills the slot with
the highlighted suggestion (or the typed title) and opens the next one (so does
clicking a suggestion); Tab on
an empty optional slot skips it. Dashed placeholders after the box name the
arguments still missing. While a command is in the bar, the results are only
that command: a preview row with exactly what Enter does, plus suggestions for
the open slot. Enter (or a click on the preview row) runs at once, resolving
what was typed in the open slot
to its top suggestion (an empty slot is never guessed), so `task test` Tab
`Programming` Tab `tomo` + Enter creates "test" in Programming due tomorrow.
Backspace in an empty slot opens the previous pill as a slot again; before the
first slot, the command turns back into its word. Course/task pills use the
card colors, date pills are gray, free text (the title) is outlined.

**Island.** Background jobs (`src/jobs`: timers, focus sessions, sync
status, notices) show in a black shell behind the bar: the job's glyph on the
left, its text on the right. A click expands it with the job's controls; a
click outside, into the search, or Esc folds it. A timer that runs out opens
it and chimes until dismissed (or for 10 seconds). A task created from the
search bar expands it to show the new card. Destructive actions (moving Done
tasks to Old, deleting Old tasks, a course, a semester or a link; restoring a
version) don't ask first: the island shows what was done, with Undo. When
edits aren't reaching the server it says so for a few seconds, then stays in
the background. With several jobs, the front one is in the island and the
others are squares beside the bar (click one to bring it forward). Jobs live
in sessionStorage per tab and account (notices not at all), never in the
vault.

Without a command the bar works like Spotlight: the gray completion and the
gray tag after the text (`— open`, `— create`) always describe the highlighted
row, so Tab and Enter never disagree.

Dates accept `today`, `tomorrow`, weekdays, `next friday`, `next week`, `in 3 days`, `in 2 weeks`, `2026-10-20`, `24.10.`,
`16 oct` (English and German), and word starts while typing (`tomo`, `fr`).
The parsers are `src/search/commands/*`, `src/lib/dateParse.ts` and
`src/search/calc.ts`; the full documentation is
`src/components/SearchGuide.tsx` with its text in `src/i18n/messages/guide.ts`
(keep it, and the `?` cheat sheet in `messages/help.ts`, in sync with the
commands and sources).

## Importing tasks

**Settings → Tasks: import / export** has a paste box for bulk task creation.
One task per line, fields separated by `|`:

```
Title | semester: SemesterName | course: CourseName | due: 2026-10-20 | status: todo | desc: Notes
```

- **Title** (required): everything before the first `|`.
- `semester:` semester name, matched case-insensitively; created if missing.
  Defaults to the active semester.
- `course:` course name, matched case-insensitively (or by the start of a word or
  the initials, e.g. `Data` for Databases, `tcs` for Theoretical CS) against the active
  semester's courses. Unknown courses are created automatically with the next
  free color. If omitted, the task has no course.
- `due:` deadline as `YYYY-MM-DD`, `today` / `tomorrow`, a weekday, `in 3 days`,
  `24.10.` or `16 oct`.
- `status:` one of `todo` (default), `doing` / `in progress`, `backlog` (also
  `later` / `someday`), `done`, or `old`; German words work as well
  (`offen`, `läuft`, `später`, `erledigt` / `fertig`, `archiv`). The keys
  (`course:`, `due:`, …) are the same in both languages.
- `desc:` description (aliases: `description:`, `notes:`). Supports inline
  markdown: `**bold**`, `*italic*`, ``code``, `[label](https://url)` and bare URLs
  (shown shortened to the host and the end of the path; the tooltip has the full address).
- `sub:` subtasks separated by `;`, done ones prefixed with `[x]`
  (`sub: Exercise 1; [x] Read chapter 3`).
- Blank lines and lines starting with `#` are ignored.
- The `|` delimiter cannot appear inside values.
- Any line with an error blocks the import and is reported with its line
  number; valid input imports exactly what was parsed.

The **Copy prompt** button on the same page copies instructions for an AI
agent (format, today's date, the active semester and its courses) so it can
turn arbitrary text into import lines; paste the text after the prompt and
the agent's answer into the import box. The prompt is built by
`lib/importPrompt.ts` from the `prompt.body` message (in the interface
language); keep it in sync with the format above in both languages.

The **Export** row on the same page downloads every task (across all
semesters) as a file in this format, so exports can be re-imported. Export is
slightly lossy: newlines become spaces, `|` becomes `¦`, `;` in subtask titles
becomes `,`, and course colors and
task ids/order are not preserved.

Example:

```
Problem set 4 | course: Analysis | due: 2026-10-15
# comment lines are ignored
Prepare tutorial | course: Programming | due: tomorrow | status: doing | desc: Slides for week 7
Buy lab notebook
```

## API

All routes live under `/api`, same origin as the app. The session is an
HttpOnly, SameSite=Strict cookie; non-GET requests must send
`X-Requested-With: study-kanban`. No CORS headers are sent.

| Route                 | Method | Description                                                   |
| --------------------- | ------ | ------------------------------------------------------------- |
| `/api/auth/params`    | POST   | `{username}` -> KDF salt + iterations (decoy for unknown users) |
| `/api/auth/signup`    | POST   | Invite code, KDF params, auth key, wrapped key bundle, public key |
| `/api/auth/login`     | POST   | `{username, authKey}` -> account + session cookie             |
| `/api/auth/logout`    | POST   | Ends the session                                              |
| `/api/auth/password`  | POST   | Re-wrapped key bundle under a new password                    |
| `/api/auth/delete`    | POST   | Deletes the account and all its data                          |
| `/api/vault`          | GET    | `?since=N`: snapshot (if behind) + entries after N            |
| `/api/vault`          | PUT    | Append one signed entry; 409 with what you missed on mismatch |
| `/api/vault/history`  | GET    | `?before=N`: entries newest first, for the history dialog     |
| `/api/vault/at`       | GET    | `?seq=N`: snapshot + deltas to rebuild the state after N      |
| `/api/auth/resume`    | POST   | Renews the session (silent reload)                            |
| `/api/mensa`          | GET    | `?mensa=htwg\|giessberg`: cached canteen menu (once per 24 h) |
| `/api/health`         | GET    | Liveness probe                                                |

Each account's vault is a hash chain of entries (`shared/protocol.ts`):
`{seq, kind: 'delta' | 'snapshot', prevHash, iv, ciphertext, sig}`. The
ciphertext's AES-GCM additional data binds it to the account, position and
previous hash; `sig` is an Ed25519 signature by the account's key. The Worker
accepts an entry only when it extends the current head and the signature
verifies against the public key registered at sign-up, so a stolen session
cookie alone cannot write, and garbage or replayed entries never get stored.
Clients verify signatures, hashes and chain links again on every pull and
refuse a chain that is shorter than, or forks from, what they already saw.

Snapshots do not erase history: entries are pruned only behind the oldest
snapshot worth keeping (the newest 10, plus all from the last 30 days), within
a 20 MB per-account quota.

## Deploy

Deployed to https://study-kanban.glcywork.workers.dev (the Worker serves both
the API and the built frontend; `public/_headers` adds CSP and other security
headers to the static assets).

One-time setup:

```sh
wrangler secret put SERVER_SECRET   # e.g. `openssl rand -base64 48`; never rotate
wrangler secret put INVITE_CODES    # comma-separated; sign-up is closed when unset
pnpm db:migrate:remote
```

To ship changes by hand:

```sh
pnpm build      # frontend into dist/
pnpm deploy     # worker + dist/ static assets
```

### GitHub Actions

- `.github/workflows/deploy.yml` — every push to `main` (or a manual run):
  install, typecheck, test, build, apply D1 migrations to production,
  `wrangler deploy`. One prod deploy at a time; a running one is never cancelled.
- `.github/workflows/preview.yml` — every push to any other branch: the same
  checks, then a version of the separate `study-kanban-preview` Worker
  (`[env.preview]` in `wrangler.toml`, own D1 database, own secrets) uploaded
  under a per-branch alias, `https://<branch-slug>-study-kanban-preview.<subdomain>.workers.dev`.
  The URL lands in the run summary. Previews never touch production data. The
  job skips (stays green) while `CLOUDFLARE_API_TOKEN` is unset or the preview
  D1 id is still the placeholder. While the branch's PR is a draft, the job
  skips `pnpm test`.
- `.github/workflows/test.yml` — when a PR is marked ready for review:
  install, typecheck, test.

Repository secrets (Settings → Secrets and variables → Actions):

- `CLOUDFLARE_API_TOKEN` — account token with Workers Scripts: Edit, D1: Edit
  and Account Settings: Read.
- `CLOUDFLARE_ACCOUNT_ID` — the account id (dashboard sidebar).

One-time preview setup:

```sh
pnpm exec wrangler d1 create study-kanban-preview
# paste the printed database_id over REPLACE_WITH_PREVIEW_D1_ID in wrangler.toml
pnpm db:migrate:preview
pnpm build && pnpm deploy:preview   # creates the Worker (CI also does this if missing)
openssl rand -base64 48 | pnpm exec wrangler versions secret put SERVER_SECRET --env preview  # NOT the production value
pnpm exec wrangler versions secret put INVITE_CODES --env preview   # NOT the production codes
```

Use `versions secret put`: CI uploads versions without deploying them, and a
plain `secret put` refuses to edit a Worker whose latest version is not
deployed. The next preview upload inherits the secrets, so re-run the Preview
workflow afterwards. Too many sign-up attempts on a preview: clear the
counters with `pnpm exec wrangler d1 execute study-kanban-preview --remote
--env preview --command "DELETE FROM rate_limits"`.

All previews share the preview database, and its migrations run on every
preview push, so a branch migration lands there before it reaches `main`.
