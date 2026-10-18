# Working on Campus Desk

University Kanban todo app (React SPA) with multi-user accounts. Each account
owns an end-to-end encrypted vault, stored as a signed hash chain in a
Cloudflare Worker backed by D1. The server only ever stores ciphertext; all
decryption and signing happen in the browser.

Live deployment: https://study-kanban.glcywork.workers.dev (the same Worker
serves the API and the built frontend).

## Commands

| Command                  | Purpose                                       |
| ------------------------ | --------------------------------------------- |
| `pnpm install`           | Install dependencies (pnpm only)             |
| `pnpm dev`               | Frontend dev server on :5173                  |
| `pnpm dev:worker`        | Worker dev server (wrangler) on :8787         |
| `pnpm db:migrate:local`  | Apply D1 migrations to the local dev DB       |
| `pnpm db:migrate:remote` | Apply D1 migrations to production D1           |
| `pnpm db:migrate:preview`| Apply D1 migrations to the preview D1 (`--env preview`) |
| `pnpm typecheck`         | TypeScript check (`tsc --noEmit`) — covers `src/` and `worker/` |
| `pnpm build`             | Production frontend build into `dist/`        |
| `pnpm deploy`            | Deploy worker + `dist/` static assets         |
| `pnpm deploy:preview`    | Deploy the preview Worker (bootstrap only; CI uploads versions) |

Typical change loop: edit → `pnpm typecheck` → `pnpm build` → `pnpm deploy`.
Deploying the frontend requires `dist/` to exist (`wrangler.toml` points the
assets at it), so always build before deploying.

CI does this for you: a push to `main` runs `.github/workflows/deploy.yml`
(typecheck, build, production migrations, deploy); a push to any other branch
runs `.github/workflows/preview.yml` (same checks, preview D1 migrations, then
`wrangler versions upload --env preview --preview-alias <branch-slug>`; the
URL is in the run summary). Previews use the separate `study-kanban-preview`
Worker and D1, never production data.

## Local development

```sh
cp .dev.vars.example .dev.vars  # once: SERVER_SECRET, INVITE_CODES
pnpm db:migrate:local          # once, or after adding a migration
pnpm dev:worker                # terminal 1
pnpm dev                       # terminal 2; proxies /api to :8787
```

The app always calls `/api` on its own origin (the session cookie is
SameSite=Strict), so use the Vite proxy rather than pointing at :8787. Sign up
with an invite code from `.dev.vars`. Signup is rate limited to 5 per IP per
hour; clear `rate_limits` in the local DB when testing repeatedly. Building
with `VITE_LOCAL_ONLY=true` gives an offline-only app (accounts are device
profiles, no network).

## Layout

```
src/
  App.tsx               gate: accounts/unlock, sync core, conflict handling
  components/
    Workspace.tsx       the whole app UI once unlocked; ALL data mutations
                       (also builds the SearchActions the search bar calls)
    Board/Column/       kanban drag & drop (@dnd-kit), collapsible columns
    TaskCard/CalendarView/MensaView   task + canteen rendering
    TaskSheet.tsx       the open task: a large card, every part edits itself, saves at once
    SubtaskList.tsx     the sheet's checklist (sortable open items, Done section, FLIP slide)
    SettingsDialog      panes: General, Global links, per-semester courses/links,
                       Tasks import/export (ImportDialog is the embedded paste form)
    SecurityDialog/     account dialog: password change, lock, sign out, delete
    HistoryDialog       server version history + restore
    SearchBar.tsx       renders what src/search returns; keyboard + chip state
    Island.tsx          dynamic island behind the bar: folded / pressed / expanded, chime
    RichInput.tsx       the bar's contenteditable: renders/reads tokens (pills), ghost, slots, tag
    SearchGuide.tsx     full search documentation (hand-written, keep in sync)
    VaultGate.tsx       sign-in / sign-up screen
    Select/DatePicker/ColorPicker   custom dropdown-style controls (portaled)
    VolumeSlider.tsx    chime volume in Settings (custom ARIA slider, mute, preview)
    Switch.tsx          on/off switch (role="switch"); use it instead of a checkbox
    Markdown.tsx        inline markdown for descriptions (React nodes only)
    Icons.tsx           inline SVG icon set — add new icons to PATHS here
  search/               the search bar's logic (see "Search bar" below)
    index.ts            SOURCES order, useSearch (command vs sources), scoping, title ghosts
    types.ts            SearchSource/SearchItem/SearchContext/SearchActions/Command
    tokens.ts           query model: Token (text | Pill), pill factories, span replace
    args.ts             argument candidates: dates (incl. prefixes), courses, tasks
    commands/           commands with arguments (task, done/doing/reopen, move), autoPill
    calc.ts             calculator (recursive descent, no eval)
    score.ts            fuzzy scoring, course abbreviation matching
    mensaQuery.ts       `mensa` query language
    sources/            one file per source (links, courses, tasks, mensa,
                       verbs, commands, coursePin, calculator, dateMath,
                       counts, help)
  jobs/                 background jobs for the island (see "Island" below)
    store.ts            Job/JobKind/JobView, sessionStorage per account, useJobs
    timer.tsx           countdown kind (ring glyph, pause/resume, stop, restart)
    ui.tsx              building blocks for a kind's expanded content
    notice.tsx          notify(): a message that pops the island open, then expires
    taskNotice.tsx      notifyTaskCreated(): the new card in the expanded island
    undo.tsx            notifyUndo(): what a destructive change did, with Undo
    focus.tsx           focus session on a task (countdown, mark done)
    sync.tsx            sync trouble status (App -> Workspace syncTrouble)
    overdue.tsx         the daily deadline nudge (red cards, then orange: due soon)
    index.ts            KINDS registry, kindOf
  lib/
    crypto.ts           ALL browser crypto: password -> auth key + KEK, key
                       bundle (DEK + Ed25519), entry seal/open, local cache
    chain.ts            verifies + decrypts runs of chain entries; detects
                       rollback/fork (ChainBreakError)
    vault.ts            localStorage: known accounts, per-user encrypted state
                       (base + unsynced current); purges pre-accounts keys
    keycache.ts         unwrapped vault keys in sessionStorage (never the password/KEK)
    remote.ts           /api client; 401 -> SessionExpiredError,
                       409 -> SyncConflictError, network -> OfflineError
    sync.ts             id-keyed diff/apply/overlap + history descriptions
    tasks.ts            createTask() factory: the only place task defaults live
    subtasks.ts         subtask list helpers (toggle/add/move keep open-then-done order)
    dateParse.ts        natural-language dates (import `due:`, quick-add, search)
    importParse.ts      parser for the line-based import format
    exportTasks.ts      serializer producing import-compatible text
    links.ts/mensa.ts   link helpers; canteen feed client (useMensa)
    sort.ts             table ordering (open -> done -> old, by deadline)
    dates.ts            overdue/due-soon logic
    duration.ts         timer lengths: parse ("25", "1h30", "25:00") and format
    usePopover.ts       popover anchor hook shared by all custom controls
shared/
  protocol.ts           wire format used by browser AND worker: entry
                       header/message/hash, limits, username rules
  mensa.ts              canteen menu types shared by worker and browser
worker/
  index.ts              router, CSRF header check, error mapping
  auth.ts               signup/login/sessions/password/delete, peppered verifiers
  vault.ts              signed-chain storage, history, pruning, quota
  mensa.ts              GET /api/mensa: cached proxy for the HTWG feed (D1, 24 h)
  ratelimit.ts          D1 fixed-window counters
  migrations/           D1 SQL migrations
```

## Architecture rules to preserve

- **Per-account encrypted vaults, signed hash chain.** Every account's
  `AppData` lives in its own vault: an append-only chain of entries
  (`shared/protocol.ts`), each a snapshot or an id-keyed delta
  (`src/lib/sync.ts`), AES-GCM encrypted with the account's DEK (header as
  AAD) and Ed25519-signed. The Worker verifies signature + `prevHash == head`
  before storing and can never read, merge or forge entries. Clients verify
  everything they pull (`lib/chain.ts`) and never accept a chain that does not
  extend their head. Never send plaintext, the password or the KEK to the
  server. All browser crypto goes through `src/lib/crypto.ts`; anything the
  Worker must compute identically (entry message/hash) belongs in
  `shared/protocol.ts`.
- **Key hierarchy:** password -> PBKDF2 -> HKDF -> `authKey` (server stores
  HMAC(SERVER_SECRET, authKey)) and `KEK` (wraps the DEK + signing key). A
  password change only re-wraps the bundle and revokes other sessions — data
  is never re-encrypted. Changing the format of either derivation breaks every
  existing account; version it instead.
- **All task mutations** happen inside `Workspace.tsx` via the `update()`
  helper (wraps `setData`); App detects dirtiness there and the debounced
  autosave in `App.tsx` diffs against the last-synced base (`baseRef`),
  encrypts only what changed, and pushes. Don't mutate `data` directly.
- **Autosave** is debounced (600 ms) and paused during card drags
  (`onDraggingChange` from Board). Keep it that way — one network request per
  settled change, not per dragover.
- **Optimistic concurrency:** `headRef` holds the chain head `{seq, hash}`
  the local state is based on; a push is entry `seq+1` with `prevHash =
  hash`. 409 carries the entries since our head (the GET body; the client
  fetches them itself if absent) and auto-merges when the edits
  touch disjoint entities; overlapping edits, rollbacks/forks and failed
  integrity checks raise the banner (`ConflictInfo.reason`) — never silently
  overwrite either side. While the banner is up, autosave and pull pause.
  Pull-on-focus skips while a pull runs or when the head was seen (pull or
  accepted push) under `PULL_MIN_INTERVAL_MS` ago.
- **Few D1 round trips:** `/api/vault` GET and PUT authenticate inside their
  D1 batch (`batchedSession` + `SESSION_USER_SQL` in `worker/auth.ts`,
  `hitForSession` for the write limit), so a pull is one round trip.
  Snapshots (first save, every 100 deltas, daily, keep-mine) do NOT clear
  history; the Worker prunes behind the oldest retained snapshot.
- **Local cache:** `study-kanban.state.<userId>` stores the encrypted synced
  `base` and unsynced `current`, so pending edits survive reloads and still
  get pushed. Keep `persistLocal()` before every push.
- **Sessions:** HttpOnly SameSite=Strict cookie (`__Host-` prefixed on https).
  Any 401 locks the app with a notice (`expireSession`); local edits are kept.
- **UI conventions:** no native dropdowns/date inputs — use the custom
  `Select`, `DatePicker`, `ColorPicker` (they share `usePopoverAnchor`, which
  listens on capture phase because modals stop mousedown propagation).
  Icons are inline SVGs in `Icons.tsx`. Styling lives in `src/index.css`
  (BEM-ish classes, theming via CSS variables in `:root` / `[data-theme='dark']`).
- **Data model conventions:** empty `courseId` means "no course"; `old` is the
  archive status (exempt from deadline highlighting; collapsed column by
  default; table sorting puts open tasks first, then backlog, then done, then
  old). `backlog` is open but off the desk: the compact column left of To do
  (`Column` `compact`, one-line `TaskCard`). It keeps deadline highlighting,
  but nothing ever moves a task out of it by itself; the user pulls (card
  button, `pull` command, the overdue nudge). `Board` shows an unknown status
  in To do so a newer client's status can't crash an older tab.
- **Subtasks** (`Task.subtasks`, absent when empty: `withSubtasks`) are a
  checklist inside the task, kept partitioned open-then-done by the helpers in
  `lib/subtasks.ts` (`saveSubtasks` in Workspace). Finishing every subtask
  never changes the task's status.
- **Editing tasks** happens in `TaskSheet` (no Save/Cancel: every edit is a
  `patchTask` at once, deletion goes through `undoable`) and as quick edits
  on board cards (`CardEditContext` in `TaskCard.tsx`, provided around the
  Board only: course pill and deadline footer open `Select`/`DatePicker`
  with a custom `trigger`, the hovered progress row ticks the next subtask).
  Quick controls sit in `card__quick`, which stops pointer and click events
  so they neither drag nor open the card. There is no create dialog: new
  tasks come from the search bar's `task`; "Add task" buttons call
  `openSearchWith` (`search/prefill.ts`) with the column (`newTaskStatus`)
  or the day (a date pill).
- **Descriptions render inline markdown** via `Markdown.tsx` (bold, italic,
  code, links). It emits React nodes only — never `dangerouslySetInnerHTML`.
  Links stop propagation so they don't open the task sheet.
- **Import/export format** is documented in the README and parsed by
  `lib/importParse.ts`. Export (`lib/exportTasks.ts`) must stay parseable by
  import — if you extend one, extend and test the other. Import maps `course:`
  onto an existing course only for strong matches (word start / initials,
  score >= 65 in `search/score.ts`); anything else creates a new course.
- **Dates:** parse natural-language dates only through `lib/dateParse.ts`
  (`parseDateAt` / `parseDateText`), never with a new ad-hoc parser.
- **New tasks:** build them with `createTask()` (`lib/tasks.ts`) so defaults
  stay in one place; apply them through `Workspace`'s `update()` like any
  other mutation.

## Search bar

The bar is data-driven: `SearchBar.tsx` only renders; behavior lives in
`src/search`.

- **Query model.** The query is `Token[]` (`search/tokens.ts`): text and pills
  (`command`, `text`, `course`, `task`, `date`) and `input` tokens. A command
  declares `params` (`types.ts` `Param`); after its pill come the filled
  arguments as pills, then the open slot as one `input` token: an editable
  box in the contenteditable that holds the caret (a zero-width space gives an
  empty one a text node; it is stripped on read; its placeholder and ghost are
  CSS `::after` from data attributes). `commands/slots.ts` (`runSlots`) builds
  every command's rows: candidates for the open slot, Tab = `commit` (or skip),
  Enter resolves typed slot text to its top candidate, never an empty slot. A pill's identity is its
  position, never its text. `RichInput` is the only component that renders
  tokens and reads them back from the DOM; programmatic changes go through the
  `tokens` prop. Every change passes `autoPill` (`commands/index.ts`), which
  turns a leading command alias + space/comma into the command pill and keeps
  the slots in shape (`withSlots`: one open slot for the first unfilled param,
  stray text moved into it). Backspace at the end goes through
  `backspaceAtEnd` (reopens the previous pill as a slot). A course
  pill at index 0 is the scope: `useSearch` narrows `tasks`, `links`,
  `semesters` to it, so sources and commands need no scope logic.
- **Two states, one layout.** With a command pill, that `Command`
  (`search/commands`) owns the whole result: a preview/run row first, then
  suggestions for the argument being typed, plus `hint` slots for missing
  arguments. Without one, every `SearchSource` in `SOURCES` (order = group
  order) returns rows; `verbs` offers the commands while their name is typed.
- **Enter vs Tab.** Enter runs `onSelect`; a command resolves typed argument
  text to its top candidate (`search/args.ts`), and the preview must show
  exactly that. Rows without `onSelect` only `fill` (new tokens). Tab applies
  the highlighted row's `fill`; its `ghost` is the gray completion. In source
  mode `useSearch` derives ghost + fill from a row title that extends the
  query, so the ghost always belongs to the highlighted row.
- **Arguments.** Resolve slot text only with the candidate helpers in
  `args.ts` / `candidatesFor` (they wrap `lib/dateParse.ts` and
  `search/score.ts`). New commands: one file in `search/commands` with
  `params` and a `run` that calls `runSlots`, added to `COMMANDS`.
- **Actions.** Anything a row does to the app goes through `SearchActions`
  (`search/types.ts`), implemented once as `searchActions` in `Workspace.tsx`.
  Add an action there, not as a new SearchBar prop.
- **Keep docs in sync.** When search behavior changes, update
  `components/SearchGuide.tsx`, the topic list in `sources/help.tsx` and the
  README "Search bar" section.
- **No eval.** Quick answers use `search/calc.ts`; keep it a parser.
- **Verifying.** There is no test runner. Parsers and commands are pure apart
  from JSX previews: exercise them with a throwaway `npx tsx` script (build
  tokens with `autoPill([text('task ')])`, type into the trailing `input`
  token, apply a row's `fill` for Tab, `backspaceAtEnd` for Backspace, call
  `commandById(id).run(ctx, at)` and `onSelect` with stub actions). The rich
  input needs a browser check (caret inside slots, ghost in the box, Tab,
  Backspace, paste); typecheck alone does not cover it.

## Island (background jobs)

A job is plain data `{id, kind, state}` in `src/jobs/store.ts`. Its `JobKind`
decides what the island shows: `view(state, now)` gives the folded island (a
glyph in the left lobe, a short text in the right one, colour, ARIA label,
`ticking`, `finished`, `expiresAt`), and `Expanded` is a component that renders
the whole expanded content (props: `state`, `now`, and `job` with `update`,
`end`, `fold`); the shell grows to its height (at least 70 px). Shared pieces are in
`src/jobs/ui.tsx` (`IslandButton(s)`, `IslandClock`, `IslandMessage`). The
store also holds which job is expanded (`expandJob`, `useExpandedJob`);
`startJob(kind, state, { expand })` or `notify({...})` pops the island open
from any action. `Island.tsx` shows one job (expanded, else finished, else
newest), re-renders every 250 ms while `ticking`, chimes (3×) on `finished`
(a kind's `nextChime` is scheduled ahead on the shared AudioContext in
`lib/chime.ts`, so it rings on time in a throttled background tab; the
`finished`/`cue` effects only ring what could not be scheduled),
ends a folded finished job after 2.6 s and an expanded one when it folds, and
ends `expiresAt` jobs unless hovered. A view with `holds` (a timer ringing:
its `alarm` chime repeats until dismissed) keeps the expanded island: outside
clicks, Esc and the search go through `foldIsland()`, which leaves it open;
squares are inert meanwhile. Nothing else takes it over either: an `expanded`
start or a `bringToFront` (another timer finishing) queues the job (`queuedAt`)
until the hold ends; it is not lingered or expired while it waits, and its
`expiresAt` counts from when it opens (`waited`). Jobs are per account in sessionStorage
(`openJobs`/`closeJobs` in Workspace); `ephemeral` ones (notices, whose
buttons are callbacks) are never saved. Focusing the search folds the island;
expanding it closes the result panel. New job: a kind in `src/jobs`, added to
`KINDS`, started from an action. The motion is CSS transitions on
`.island--open/--pressed/--expanded/--folding`: growing and expanding spring,
shrinking does not.

Several jobs can run. The front one (expanded, else finished, else highest
`priority`, newest first) is in the island; the rest float beside the bar as
squares (`bringToFront` on click). When the front job ends, folds behind
one that outranks it, or a square comes to the front while folded (a timer
finishing behind another), the island first shrinks behind the bar with the
leaving job's content (`handoff` in Island.tsx, ~0.5 s), then grows out with
the next one, whose square merges in; the leaving job becomes a square only
then (never in the shell and a square at once). Squares never jump: their
order is kept (`arrange`), slots open and close by margin, and an ended
job's square shrinks in place (`gone`). When another job takes over the expanded island (a square
opened over it, an urgent notice), it stays open and `swap` animates the old
content out and the new one in. Otherwise never swap content inside an open
shell. Expanded content that needs the app uses
`useJobApp()` (tasks, courses, openTask, updateTask, setDeadlines,
retrySync), provided by Workspace; persisted jobs keep ids only and look the
rest up there.

**How a job enters** (`startJob(..., { show })`): `folded` for background jobs
(timers, focus); `expanded` for urgent things about what you just did (undo,
task created): opens at once and stays until it ends or is folded (behind a
held island it waits, see above);
`announce` for things to notice but not act on (offline): queued, opened by
the island when nothing else is expanded and the search has no focus, folded
by itself after `ANNOUNCE_MS` (not while hovered), then shown by priority, so
sync sits behind a running timer as a square.

**Undo instead of confirms.** Destructive changes go through `undoable()` in
`Workspace.tsx`: apply at once, then `notifyUndo` with the reverse delta
(`diffAppData(after, before)`, applied with `applyDelta`), so Undo restores
only what that change touched. Don't add `window.confirm` for anything undo
can restore; only irreversible things (account deletion, signing out with
unsynced edits) still ask. While expanded, the top bar is lifted above modals
so an undo after deleting in Settings is reachable.

## Configuration & secrets

- `wrangler.toml` — Worker name, D1 binding (`DB`), real `database_id`,
  static assets from `./dist`. `[env.preview]` is the preview Worker
  (`study-kanban-preview`, `preview_urls = true`); `main`/`assets` are
  inherited, bindings are not, so it repeats its own D1 block. Its
  `database_id` placeholder must be replaced once (`pnpm exec wrangler d1
  create study-kanban-preview`); until then the preview workflow skips.
- `public/_headers` — CSP and security headers for the static assets (copied
  into `dist/`). New external origins (fonts, APIs) must be allowed there.
- `.dev.vars` (gitignored, template `.dev.vars.example`) — local secrets.
- Production secrets: `wrangler secret put SERVER_SECRET` (>= 32 chars; peppers
  auth verifiers, session hashes and decoy salts — rotating it locks everyone
  out) and `wrangler secret put INVITE_CODES` (comma-separated; signup closed
  when unset).
- Preview secrets: the same two via `wrangler versions secret put ... --env
  preview` (plain `secret put` fails once CI has uploaded an undeployed
  version), then re-run the Preview workflow so the next upload carries them.
  Values must differ from production. Clear preview sign-up limits with
  `wrangler d1 execute study-kanban-preview --remote --env preview --command
  "DELETE FROM rate_limits"`.
- GitHub Actions secrets: `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit, D1:
  Edit, Account Settings: Read) and `CLOUDFLARE_ACCOUNT_ID`. Jobs run in the
  `production` / `preview` environments. pnpm is pinned in the workflows
  (`pnpm/action-setup`); bump it there when upgrading pnpm locally.
- There are no build-time secrets anymore; never put a credential in a
  `VITE_*` variable — it ships in the public bundle.
- `.wrangler/` — local dev state (D1 sqlite). Deleting `.wrangler/state/v3/d1`
  resets the local DB; re-run `pnpm db:migrate:local` afterwards.

## Gotchas

- Use pnpm, not npm/yarn. `pnpm.onlyBuiltDependencies` allowlists build
  scripts (esbuild, workerd, wrangler) — new packages with install scripts
  need adding there.
- pnpm runs with a frozen lockfile by default in some setups; if `pnpm install`
  complains after changing package.json, use `pnpm install --no-frozen-lockfile`.
- Adding a D1 schema change: create `worker/migrations/NNNN_*.sql`, then run
  both `pnpm db:migrate:local` and `pnpm db:migrate:remote` before deploying.
- Data tables: `users`, `sessions`, `vault_entries` (PK `user_id, seq`),
  `rate_limits`, `mensa_cache`. The pre-accounts `vaults`/`vault_deltas` tables (migrations
  0001/0002) are no longer read by any code.
- Wrong-password detection relies on AES-GCM auth failure when unwrapping the
  key bundle (`WrongPasswordError`); the server answers a wrong auth key with
  403 `invalid_credentials` (401 is reserved for "no session").
- Ed25519 needs a current browser (Chrome 137+, Firefox 129+, Safari 17+).
- Free-plan Workers have a 10 ms CPU budget; keep per-request work
  O(entry) — validate big ciphertext with `isBase64Text` (regex), not by
  decoding it.
- The Mensa feed (`worker/mensa.ts`) is fetched server-side at most once per
  24 h and cached in D1 (the Cache API does not work on workers.dev); the
  browser only calls `/api/mensa`, so no new CSP origin is needed.
- Boot calls `purgeObsoleteStorage()`, which deletes what pre-accounts
  versions left in browser storage (`study-kanban.vault`, `study-kanban.v1`,
  the old `study-kanban.key` session cache).
