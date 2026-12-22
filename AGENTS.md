# Working on Campus Desk

University Kanban todo app (React SPA), multi-user. Each account owns an
end-to-end encrypted vault: a signed hash chain stored by a Cloudflare Worker
on D1. The server only stores ciphertext; decryption and signing happen in the
browser. Live: https://study-kanban.glcywork.workers.dev (one Worker serves
API and frontend).

Name features with the terms in `GLOSSARY.md` (Old, Doing Today, Large Task,
pill, pinned course, …) in code comments, docs, commits and issues.

## Commands

pnpm only; scripts in `package.json`. Loop: edit → `pnpm typecheck` →
`pnpm test` → `pnpm build`; check UI changes in the browser too.

Tests (Vitest, `vitest.config.ts`), one project per runtime:

- `test/worker/`: the API in workerd (`@cloudflare/vitest-plugin`) against a
  D1 migrated from `worker/migrations`; vault entries are signed with the real
  `src/lib/crypto.ts`. D1 is shared by the tests of a file: use fresh
  accounts (`signUp()`), or clear tables in `beforeEach`.
- `test/dom/`: jsdom, no browser. `app.test.tsx` and `features.test.tsx`
  drive the whole app (offline-only build) through `harness.tsx`: sign-up,
  creating cards from the search bar, dragging them (`layout.ts` gives the
  board a fake layout so dnd-kit can hit-test; `dragCard()`), writing notes
  in CodeMirror, reloads. Also `liveMarkdown`, `NoteEditor`, browser crypto.
  `setup.ts` stubs what jsdom lacks (canvas, `animate`, fonts,
  `ResizeObserver`, `scrollIntoView`).
- `test/build/`: `vite build` + `wrangler deploy --dry-run` into a temp dir,
  then checks the output (CodeMirror stays lazy, font preload, budget);
  `wrangler d1 migrations apply` on local databases (both environments, and
  the newest migration onto existing data).
- `test/worker/migrations.test.ts`: every upgrade path, from an empty
  database and from each older schema with a row in every table; rows must
  survive. A new table needs a row in its `SEED` (the test says so).
- `test/fixtures/vault-v2.json` pins an account made by today's crypto. If a
  test on it fails, existing accounts would break: fix the code, never
  regenerate the fixture.

Local: `cp .dev.vars.example .dev.vars`, `pnpm db:migrate:local`, then
`pnpm dev:worker` + `pnpm dev`, and always use the Vite proxy (:5173; the
session cookie is SameSite=Strict). Sign-up needs an invite code and is
limited to 5/IP/hour (clear `rate_limits`). `VITE_LOCAL_ONLY=true` builds an
offline-only app (accounts are device profiles).

CI: push to `main` deploys production; any other branch uploads a preview of
the separate `study-kanban-preview` Worker + D1 (URL in the run summary).
Deploy, secrets and preview setup: README "Deploy".

## Layout

```
src/
  App.tsx            gate: accounts, passwords, unlock/lock (sync: lib/useVaultSync)
  types.ts seed.ts   AppData model; demo data
  phone.css          everything the phone version styles, inside one media query
  components/
    Workspace.tsx    the app once unlocked; applies ALL data mutations, searchActions
    Board/Column/TaskCard   dnd-kit board, collapsible + compact columns
    TaskSheet.tsx    the Large Task (grows out of its card, edits save at once)
    SubtaskList.tsx  the Large Task's checklist (+ SubtaskBar)
    TopBar/Sidebar/SidebarMensa/TodayPanel (Agenda)/CalendarView/MensaView
    SettingsDialog   shell + settings/ (a pane per file: General, Tasks,
                     Semester, LinkList); ImportDialog = embedded paste form
    SecurityDialog   password, lock, sign out, delete; HistoryDialog: versions
    SearchBar.tsx    renders src/search results; keyboard + pill state
    RichInput.tsx    the bar's contenteditable (tokens, ghost, slots)
    SearchGuide.tsx  hand-written search docs (keep in sync)
    Island.tsx       the island behind the bar
    VaultGate.tsx    sign-in / sign-up
    Select/DatePicker/ColorPicker/VolumeSlider/Switch   custom controls
    Modal IconButton HoldButton Field Popover Dot CoursePill   shared parts
    notes/           NotesView, NoteEditor, NotePreview, liveMarkdown (CodeMirror, lazy)
    phone/           the phone version: PhoneShell (tabs, Agenda, Tasks lists,
                     More), PhoneTask
    Markdown.tsx     inline markdown (React nodes only)
    Icons.tsx        inline SVG icons (add to PATHS)
  search/            index.ts (SOURCES, useSearch, pinned course, ghosts), types.ts,
                     tokens.ts, args.ts, prefill.ts (openSearchWith), calc.ts,
                     score.ts, match.ts (forgiving note search), mensaQuery.ts, commands/ (+ slots.ts, shared),
                     sources/ (one file per source)
  i18n/              index.ts (t, rich, locale, setLang/useLang), define.ts,
                     catalog.ts, messages/<area>.ts (en + de per file)
  jobs/              store.ts, ui.tsx, index.ts (KINDS), colors.ts (ISLAND),
                     entries.ts (order/squares), chimes.ts (ring/schedule);
                     kinds: timer, focus, notice, taskNotice, undo, sync,
                     conflict
  lib/
    useVaultSync.ts  sync core: session, local cache, autosave, pull, conflicts
    dataOps.ts       pure AppData -> AppData steps (Workspace applies them)
    crypto.ts        ALL browser crypto (keys, bundle, seal/open)
    chain.ts         verify + decrypt chain runs, ChainBreakError
    vault.ts keycache.ts   localStorage state; session key cache (never KEK)
    remote.ts        /api client (401/409/offline errors)
    sync.ts          id-keyed diff/apply/overlap, history descriptions
    tasks.ts subtasks.ts   createTask() defaults; subtask helpers
    agenda.ts phone.ts  the phone's Agenda groups; its query, keyboard, back button
    notes.ts saveBeat.ts   createNote(), labels; flush requests
    dateParse.ts dates.ts duration.ts sort.ts
    importParse.ts exportTasks.ts importPrompt.ts
    links.ts mensa.ts chime.ts confetti.ts debug.ts text.ts cx.ts storage.ts
                     (storage*: blocked-safe local/sessionStorage; use it, not raw)
    hooks: useEscape useOutsideClick useTimeout useTheme (+ palette) usePopover
shared/              protocol.ts (wire format for browser AND worker), mensa.ts
worker/              index.ts (router, CSRF), http.ts, auth.ts, vault.ts,
                     mensa.ts (24 h D1-cached feed per canteen), ratelimit.ts, migrations/
docs/                design notes (timetable.md planned; backlog.md, notes.md shipped);
                     agents/ (area guides below, skill config)
```

## Area guides

Read the guide before changing its area:

- **Search bar** (`src/search`, `SearchBar`, `RichInput`, commands):
  `docs/agents/search-bar.md`
- **Island** (`src/jobs`, any status, notice or undo): `docs/agents/island.md`
- **Languages** (any user-visible string, dates, typed keywords):
  `docs/agents/i18n.md`

## Architecture rules

- **Vaults.** `AppData` is an append-only chain of snapshot / id-keyed delta
  entries (`shared/protocol.ts`, `lib/sync.ts`), AES-GCM with the DEK (header
  as AAD), Ed25519-signed. The Worker checks signature + `prevHash == head`
  and can never read, merge or forge. Clients verify every pull
  (`lib/chain.ts`) and reject chains that don't extend their head. Only
  ciphertext leaves the browser (never plaintext, password or KEK). Browser
  crypto only in `lib/crypto.ts`; anything both sides compute goes in
  `shared/protocol.ts`.
- **Keys.** password → PBKDF2 → HKDF → `authKey` (server stores
  HMAC(SERVER_SECRET, authKey)) and `KEK` (wraps DEK + signing key). Password
  change re-wraps and revokes other sessions; data is never re-encrypted.
  Changing a derivation breaks every account: version it.
- **Mutations** only in `Workspace.tsx` via `update()` (wraps `setData`); the
  pure `AppData -> AppData` steps live in `lib/dataOps.ts` and only Workspace
  calls them. Autosave (`lib/useVaultSync.ts`) is debounced 600 ms, paused
  during drags (`onDraggingChange`), diffs against `baseRef`, encrypts only
  the change. Keep `persistLocal()` before every push
  (`study-kanban.state.<userId>` holds encrypted `base` + unsynced `current`).
- **Concurrency.** `headRef` = `{seq, hash}`; push is `seq+1` with
  `prevHash = hash`. A 409 brings the newer entries (or the client fetches
  them); disjoint edits auto-merge; overlaps, rollbacks/forks and integrity
  failures raise the `conflict` job (`ConflictInfo.reason`) and pause
  autosave/pull: every overwrite is the user's explicit choice. All of this is
  `useVaultSync`; `App` only supplies accounts. Pull-on-focus skips if a pull
  runs or the head was seen under `PULL_MIN_INTERVAL_MS` ago.
- **D1.** Vault GET/PUT authenticate inside their batch (`batchedSession`,
  `SESSION_USER_SQL`, `hitForSession`): one round trip. Snapshots (first save,
  every 100 deltas, daily, keep-mine) keep history; the Worker prunes behind
  the oldest retained snapshot.
- **Sessions.** HttpOnly SameSite=Strict cookie (`__Host-` on https). Any 401
  locks with a notice (`expireSession`), keeping local edits.
- **Tasks.** Build with `createTask()`. Edit in the Large Task
  (`TaskSheet`; every edit saves through `saveTask`, no Save/Cancel). New
  tasks come only from the search `task` command; "Add task" buttons call
  `openSearchWith` (`search/prefill.ts`) with a status or a date pill.
  Subtasks (`Task.subtasks`, absent when empty: `withSubtasks`) stay
  open-then-done via `lib/subtasks.ts`; finishing them never changes status.
- **Notes** (`docs/notes.md`). `AppData.notes` has no synced order (lists sort
  by time). Build with `createNote()`. Body typing pushes on a slow beat (3 s
  idle, 30 s at most; local cache sooner), everything else on 600 ms;
  `requestFlush()` when a note is left. CodeMirror (ADR 0001) stays out of the
  main chunk: import `liveMarkdown` only from lazy modules.
- **Statuses.** Empty `courseId` = no course. `old` is Old (no deadline
  highlight, column collapsed). `backlog` is the Backlog: an open task off the
  board's main columns (compact column left of To do, one-line cards, keeps
  deadline highlight, leaves only when the user pulls). `in_progress` is
  Doing Today. Sort: To do / Doing Today, Backlog, Done, Old. `Board` shows
  unknown statuses in To do.
- **UI.** Custom controls only: `Select`, `DatePicker`, `ColorPicker`,
  `Switch` (popovers are `Popover` + `usePopoverAnchor`, capture phase).
  Reuse before writing JSX: `Modal`/`ModalHead` (dialogs, Esc, label),
  `IconButton`, `HoldButton` (held down until its bar fills, for deliberate
  actions), `Field`, `Dot`, `CoursePill`; hooks `useEscape`,
  `useOutsideClick`, `useTimeout`. Icons only in `Icons.tsx` (except the live
  `TimerGlyph`; `Logo` is `public/favicon.svg`, `favicon-warm.svg` for the
  warm palette). Styles in `src/index.css`, BEM-ish, every color/radius/font
  size from a variable. Colors come in four blocks, palette (cool, warm;
  `data-palette`) × theme: `:root`, `[data-theme='dark']` and the two
  `[data-palette='warm']` overrides; a new color token needs a value in
  each. `--urgent` follows `data-deadline`. Shared bases
  (`.ghost-btn`, `.popover`, `.dot`) before per-component copies. New
  colors follow the OKLCH recipe in the `:root` comment; a fill under white
  text is a `*-solid` token; a course color renders only through
  `--course-ink` / `--course-tint` / `--course-dot` (`CoursePill`, `Dot`
  pass it as `--course-color`). Inline `style` only for runtime values
  (course colors, positions, progress).
  Descriptions render via `Markdown.tsx` (React nodes); its links stop
  propagation.
- **Phone version.** `PHONE_QUERY` (`lib/phone.ts`: small *and* touch, so a
  narrow desktop window never matches) makes `Workspace` render `PhoneShell`
  (lazy) instead of the sidebar, top bar and board. Same data, mutations,
  dialogs, `SearchBar` and island. `View` is shared: `calendar` is the phone's
  Agenda (its first screen), `kanban` its Tasks lists. Phone styles go only in
  `src/phone.css`, never in `index.css`; fields there are 16px (iOS zooms into
  smaller ones). Creating stays in the search bar here too: `SearchBar`'s
  `touch` puts Tab (Next) and Enter (create) on buttons. Every new
  dialog also goes in Workspace's `closeDialog`, or the phone's back button
  leaves the app instead of closing it.
- **Feedback** goes through the island: every status, notice, progress or
  undo is a job (`docs/agents/island.md`).
- **Text** is a message in both languages (`docs/agents/i18n.md`).
- **Import/export.** Format in the README, parsed by `lib/importParse.ts`;
  `lib/exportTasks.ts` must stay parseable by it (extend and test both).
  `course:` maps to an existing course only on strong matches (score >= 65).
- **Dates** only through `lib/dateParse.ts` (`parseDateAt` / `parseDateText`,
  `fromISO` / `toLocalISO` / `shiftISO`) and `lib/dates.ts` (`daysUntil`,
  deadline state).

## Configuration

- `wrangler.toml`: Worker, D1 `DB`, assets `./dist`. `[env.preview]` repeats
  its D1 block (bindings aren't inherited).
- `public/_headers`: CSP; allow any new external origin there.
- `SERVER_SECRET` peppers verifiers, sessions and decoy salts: rotating it
  locks everyone out. Credentials stay out of `VITE_*` (it ships in the
  bundle).
- GitHub environments `production` / `preview`; pnpm is pinned in
  `pnpm/action-setup`.

## Gotchas

- New packages with install scripts go in `pnpm.onlyBuiltDependencies`. If
  the lockfile is frozen after a package.json change: `pnpm install
  --no-frozen-lockfile`.
- Schema change: `worker/migrations/NNNN_*.sql` (numbered without gaps;
  `pnpm test` checks it against older schemas), migrate local and remote
  before deploying. Live tables: `users`, `sessions`, `vault_entries` (PK
  `user_id, seq`), `rate_limits`, `mensa_feeds` (a row per canteen);
  `mensa_cache`, `vaults`, `vault_deltas` are unused.
- `.wrangler/state/v3/d1` is the local DB; delete + re-migrate to reset.
- Wrong password = AES-GCM failure unwrapping the bundle
  (`WrongPasswordError`); a wrong auth key is 403 `invalid_credentials` (401
  means no session).
- Ed25519 needs Chrome 137+, Firefox 129+, Safari 17+.
- Free-plan 10 ms CPU: keep requests O(entry); validate ciphertext with
  `isBase64Text`, don't decode.
- Mensa: the browser only calls `/api/mensa` (Cache API doesn't work on
  workers.dev, hence D1).
- Boot runs `purgeObsoleteStorage()` (pre-accounts keys).
- `pnpm test` prints `"node:inspector" ... is not available` from the worker
  project: Vitest's own import, harmless. Don't add `nodejs_compat` for it
  (production runs without it, and the tests should too).

## Agent skills

- **Issue tracker:** GitHub Issues via `gh` (`docs/agents/issue-tracker.md`).
- **Triage labels:** the five defaults (`docs/agents/triage-labels.md`).
- **Domain docs:** single context, `GLOSSARY.md` + `docs/adr/`
  (`docs/agents/domain.md`).
