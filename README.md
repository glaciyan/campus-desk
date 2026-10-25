# Campus Desk

University todo app with an Airtable-inspired Kanban board (To do / Doing Today /
Done), drag & drop, semester-based course management, deadline highlighting, a
light/dark theme, a command-style search bar, calendar view, the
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
| `pnpm typecheck`         | TypeScript check (no emit)             |

## Features

- Kanban view with drag & drop and animated card movement. A held card shows
  where it will land and is saved once, on the drop; Esc or a drop outside the
  board puts it back. Mouse, touch (press and hold; a swipe still scrolls) and
  keyboard (Tab to a card, Enter opens it, Space lifts it, arrows move it
  within and across columns, Space drops). Resting on a collapsed column opens
  it; a drop that lands out of sight says so in the island, with undo
- Backlog: a side tray left of To do for tasks that are real but not now.
  Its cards are one line (course dot, title, date); hover shows a "To do"
  button. To do's header action sends undated tasks and ones due in over 2
  weeks there (with undo). Nothing moves back by itself: due-soon and overdue
  backlog cards turn amber/red, show on the collapsed rail and in the daily
  nudge, which can pull them to To do
- Clicking a card grows it into a large editable version of itself: every
  part edits in place and saves at once; delete has undo
- Subtasks: a checklist inside a task; checking one slides it into a Done
  section. Cards show progress (`2/5`); finishing all never moves the task
- New tasks come from the search bar (`task`); a column's or calendar day's
  "Add task" opens it preset to that column or day
- Airtable-style layout: collapsible sidebar with an Agenda (overdue, due
  today and Doing Today tasks) and today's Mensa menu, dark/light theme
- Finder-style search bar (top centre, `/` or Ctrl/Cmd+K) that finds links,
  courses, tasks and Mensa dishes and also runs actions, with inline chips,
  suggestions and quick answers; see [Search bar](#search-bar). Courses,
  semesters, links and Moodle ids are managed in one settings-style dialog: a
  course just gets a Moodle id (the title is the course name), plain links are
  global or per semester, tags act as aliases. All of it lives in the encrypted vault
- Calendar view (tasks by deadline; drag a task to another day, rest on a
  month arrow to turn the month, or drop it on "No deadline"; keyboard: arrows
  by day/week, Page Up/Down by month) and Mensa view (HTWG and Giessberg canteen
  menus from a cached feed proxy, the choice is remembered per device: week strip with diet dots, diet filter that also dims days
  without a match, student prices, allergen codes on demand)
- Task fields: title, description, deadline, status, course (optional); descriptions
  render inline markdown (bold, italic, code, clickable links)
- Deadline highlighting: overdue in red, due within 3 days in amber
- Semesters with editable course lists and per-course colors
- English and German: **Settings → General → Language** (also a button on the
  sign-in screen). The choice is per device, defaults to the browser's language
  and is not part of the vault; see [Languages](#languages)
- Accounts: invite-only sign-up, one separate encrypted vault per user. The
  password never leaves the browser; the vault keys are cached in
  sessionStorage so reloads are silent, and Lock clears them. Known accounts
  unlock offline from the local copy of their wrapped keys
- Account dialog: change password (re-wraps the keys, signs out other
  devices), sign out and remove the local copy, delete the account
- Vandal resistance: writes need both a session and a signature from a key
  only the password unlocks; the server rejects unsigned, replayed or
  out-of-order entries, and clients reject anything that fails verification
  or rolls the chain back (a conflict notice in the island, local copy kept)
- Version history: 30 days / last 10 snapshots of signed history, browsable
  with change descriptions; restoring saves the old state as a new change
- Server sync: optimistic concurrency on the chain head (409 on mismatch).
  When the worker is unreachable the app keeps working from the local
  encrypted cache, and unsynced edits survive reloads
- Multi-device editing: on tab focus the app flushes pending edits and pulls
  the server version; stale tabs adopt newer data silently. When both a device
  and the server have diverged, the island shows a conflict with an explicit
  choice (keep my changes / load their version) instead of silently losing
  edits.
  Tab switches and hides flush unsaved changes immediately (keepalive request)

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

Press `/` or Ctrl/Cmd+K. With nothing typed it lists the quick links of the
active semester. Type `?` (or press **Help** in the panel) for a clickable cheat
sheet, and open the full **Search guide** from there.

| Type                                   | Result                                                        |
| -------------------------------------- | ------------------------------------------------------------- |
| any words                              | app commands, links, Moodle courses, courses, tasks (fuzzy, any order) |
| `mensa [day] [diet] [text]`            | dishes of the chosen canteen, e.g. `mensa fri vegan curry`    |
| `giessberg`, `htwg`                    | switch the canteen and open the Mensa view                    |
| `task Title ⇥ course ⇥ date`           | creates a To do task: `task Read ch 5` Tab `db` Tab `fri` (a column's "Add task" opens it for that column, a calendar day's with its date) |
| `done` / `doing` / `reopen` + task     | changes the status of the best matching task                  |
| `backlog` / `later` + task, `pull` + task | moves a task to the Backlog, or from it back to To do      |
| `move` / `postpone` + task ⇥ date      | `move tutorial` Tab `friday`, `postpone tutorial` Tab `by 2 days` |
| `timer 25` / `timer 1h30 ⇥ label`      | countdown in the island that grows out of the bar; click it for pause / stop |
| `focus` / `pomodoro` + task ⇥ work ⇥ pause | pomodoro on a task, cycling work and pause (25 and 5 min default); mark it done from the island |
| `@course`                              | pins a course; results and new tasks are limited to it        |
| `calendar`, `dark`, `lock`, … | app commands (German: `kalender`, `dunkel`, `sperren`, …)      |
| `2*(3+4)`, `days until 24 dec`         | quick answers, shown as a gray tag after the text             |
| `overdue`, `today`, `this week`, `done` | task counts, with the matching tasks listed                  |

Every command also has German words: `aufgabe`, `erledigt` / `fertig`,
`starten` / `anfangen`, `öffnen` / `holen`, `später`, `verschieben` / `verlegen`,
`timer` / `wecker`, `fokus`; the count words `überfällig`, `heute`, `woche`,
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

**Island.** Background jobs (`src/jobs`: timers, focus sessions, sync status,
notices) show in a
black shell behind the bar that grows out of both ends while one runs: the
job's glyph on the left, its text on the right. A click drops it down into the
expanded island with the job's controls and a large value; a click outside,
into the search, or Esc folds it. A timer that runs out opens it on Done and
chimes until dismissed (or for 10 seconds); nothing folds it meanwhile. Actions
can pop it open themselves: a task
created from the search bar drops it down further and shows the new card,
which opens the task on click. Destructive actions (deleting a task, the
archive, a course, a semester, a link; restoring a version) no longer ask
first: the island shows what was done with Undo. Once a day it lists overdue
tasks and those due soon (the red and orange cards), and when edits are not reaching the server it opens for a few seconds
to say so, then stays in the background (behind a running timer). Several jobs can
run: the one in front is in the island, the others float beside the bar as
small squares (click one to bring it forward). Jobs
live in sessionStorage for the tab and account (notices not at all), never in
the vault.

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
  markdown: `**bold**`, `*italic*`, ``code``, `[label](https://url)` and bare URLs.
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
  install, typecheck, build, apply D1 migrations to production, `wrangler
  deploy`. One prod deploy at a time; a running one is never cancelled.
- `.github/workflows/preview.yml` — every push to any other branch: the same
  checks, then a version of the separate `study-kanban-preview` Worker
  (`[env.preview]` in `wrangler.toml`, own D1 database, own secrets) uploaded
  under a per-branch alias, `https://<branch-slug>-study-kanban-preview.<subdomain>.workers.dev`.
  The URL lands in the run summary. Previews never touch production data. The
  job skips (stays green) while `CLOUDFLARE_API_TOKEN` is unset or the preview
  D1 id is still the placeholder.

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
