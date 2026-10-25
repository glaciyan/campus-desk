# Working on Campus Desk

University Kanban todo app (React SPA), multi-user. Each account owns an
end-to-end encrypted vault: a signed hash chain stored by a Cloudflare Worker
on D1. The server only stores ciphertext; decryption and signing happen in the
browser. Live: https://study-kanban.glcywork.workers.dev (one Worker serves
API and frontend).

## Commands

pnpm only. `install`, `dev` (Vite :5173, proxies `/api`), `dev:worker`
(wrangler :8787), `typecheck` (`src/` + `worker/`), `build` (into `dist/`),
`deploy` (needs `dist/`), `deploy:preview` (bootstrap only),
`db:migrate:local|remote|preview`.

Loop: edit → `pnpm typecheck` → `pnpm build`. CI deploys: push to `main` runs
`deploy.yml` (typecheck, build, prod migrations, deploy); any other branch runs
`preview.yml` (preview D1 migrations, `wrangler versions upload --env preview
--preview-alias <branch-slug>`, URL in the run summary). Previews use the
separate `study-kanban-preview` Worker and D1.

Local: `cp .dev.vars.example .dev.vars` (SERVER_SECRET, INVITE_CODES), `pnpm
db:migrate:local`, then `dev:worker` + `dev`. Always go through the Vite proxy
(session cookie is SameSite=Strict). Sign-up needs an invite code and is
limited to 5/IP/hour (clear `rate_limits`). `VITE_LOCAL_ONLY=true` builds an
offline-only app (accounts are device profiles).

## Layout

```
src/
  App.tsx            gate: accounts, passwords, unlock/lock (sync: lib/useVaultSync)
  types.ts seed.ts   AppData model; demo data
  components/
    Workspace.tsx    the app once unlocked; applies ALL data mutations, searchActions
    Board/Column/TaskCard   dnd-kit board, collapsible + compact columns
                     (drag preview local to Board; one placeTask on drop)
    TaskSheet.tsx    the open task (grows out of its card, edits save at once)
    SubtaskList.tsx  the sheet's checklist (+ SubtaskBar)
    TopBar/Sidebar/SidebarMensa/TodayPanel/CalendarView/MensaView
    SettingsDialog   shell + settings/ (a pane per file: General, Tasks,
                     Semester, LinkList); ImportDialog = embedded paste form
    SecurityDialog   password, lock, sign out, delete; HistoryDialog: versions
    SearchBar.tsx    renders src/search results; keyboard + chip state
    RichInput.tsx    the bar's contenteditable (tokens, ghost, slots)
    SearchGuide.tsx  hand-written search docs (keep in sync)
    Island.tsx       dynamic island behind the bar
    VaultGate.tsx    sign-in / sign-up
    Select/DatePicker/ColorPicker/VolumeSlider/Switch   custom controls
    Modal IconButton Field Popover Dot CoursePill   shared parts
    Markdown.tsx     inline markdown (React nodes only)
    Icons.tsx        inline SVG icons (add to PATHS)
  search/            index.ts (SOURCES, useSearch, scope, ghosts), types.ts,
                     tokens.ts, args.ts, prefill.ts (openSearchWith), calc.ts,
                     score.ts, mensaQuery.ts, commands/ (+ slots.ts, shared),
                     sources/ (one file per source)
  i18n/              index.ts (t, rich, locale, setLang/useLang), define.ts,
                     catalog.ts, messages/<area>.ts (en + de per file;
                     dnd.ts = drag announcements)
  jobs/              store.ts, ui.tsx, index.ts (KINDS), colors.ts (ISLAND),
                     entries.ts (order/squares), chimes.ts (ring/schedule);
                     kinds: timer, focus, notice, taskNotice, undo, sync,
                     overdue, conflict
  lib/
    useVaultSync.ts sync core: session, local cache, autosave, pull, conflicts
    dataOps.ts       pure AppData -> AppData steps (Workspace applies them)
    crypto.ts        ALL browser crypto (keys, bundle, seal/open)
    chain.ts         verify + decrypt chain runs, ChainBreakError
    vault.ts keycache.ts   localStorage state; session key cache (never KEK)
    remote.ts        /api client (401/409/offline errors)
    sync.ts          id-keyed diff/apply/overlap, history descriptions
    tasks.ts subtasks.ts   createTask() defaults; subtask helpers
    dateParse.ts dates.ts duration.ts sort.ts
    importParse.ts exportTasks.ts importPrompt.ts
    dnd.ts           drag shared by Board + CalendarView: sensors, hit test,
                     keyboard steps, drop animation, dwell, openOnEnter
    links.ts mensa.ts chime.ts confetti.ts debug.ts text.ts cx.ts storage.ts
                     (storage*: blocked-safe local/sessionStorage; use it, not raw)
    hooks: useEscape useOutsideClick useTimeout useTheme usePopover
shared/              protocol.ts (wire format for browser AND worker), mensa.ts
worker/              index.ts (router, CSRF), http.ts, auth.ts, vault.ts,
                     mensa.ts (24 h D1-cached feed per canteen), ratelimit.ts, migrations/
docs/                design notes (timetable.md planned; backlog.md, dragdrop.md shipped)
```

## Architecture rules

- **Vaults.** `AppData` is an append-only chain of snapshot / id-keyed delta
  entries (`shared/protocol.ts`, `lib/sync.ts`), AES-GCM with the DEK (header
  as AAD), Ed25519-signed. The Worker checks signature + `prevHash == head`
  and can never read, merge or forge. Clients verify every pull
  (`lib/chain.ts`) and reject chains that don't extend their head. Never send
  plaintext, password or KEK. Browser crypto only in `lib/crypto.ts`; anything
  both sides compute goes in `shared/protocol.ts`.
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
  failures raise the `conflict` island job (`ConflictInfo.reason`) and pause
  autosave/pull. All of this is `useVaultSync`; `App` only supplies accounts.
  Never silently overwrite. Pull-on-focus skips if a pull runs or the head was
  seen under `PULL_MIN_INTERVAL_MS` ago.
- **D1.** Vault GET/PUT authenticate inside their batch (`batchedSession`,
  `SESSION_USER_SQL`, `hitForSession`): one round trip. Snapshots (first save,
  every 100 deltas, daily, keep-mine) keep history; the Worker prunes behind
  the oldest retained snapshot.
- **Sessions.** HttpOnly SameSite=Strict cookie (`__Host-` on https). Any 401
  locks with a notice (`expireSession`), keeping local edits.
- **Drag and drop** (`lib/dnd.ts`). A drag is a preview: the Board keeps its
  own `lists` while a card is held and calls `onPlace` once on the drop
  (`ops.placeTask`, a no-op returns the same `AppData`); Esc or no target
  changes nothing. Mouse, touch (press and hold) and keyboard sensors via
  `useDragSensors`; the hit test is the point (pointer, or the held card's
  middle for keys), never card corners. Read the dragged task from the
  draggable's id, not `data` (a source that unmounts mid-drag loses it).
  Announcements and instructions are `messages/dnd.ts`. A drop out of sight
  (collapsed column, hidden calendar chip, no deadline) goes through
  `undoable()` so the island says where it went.
- **Tasks.** Build with `createTask()`. Edit in `TaskSheet` (every edit saves
  through `saveTask`, no Save/Cancel; delete via `undoable`). No create
  dialog: new tasks come from the search `task` command; "Add task" buttons
  call `openSearchWith` (`search/prefill.ts`) with a status or a date pill.
  Subtasks (`Task.subtasks`, absent when empty: `withSubtasks`) stay
  open-then-done via `lib/subtasks.ts`; finishing them never changes status.
- **Data model.** Empty `courseId` = no course. `old` = archive (no deadline
  highlight, collapsed). `backlog` = open but off the desk (compact column
  left of To do, one-line cards, keeps deadline highlight, never moved out
  automatically; the user pulls). Sort: open, backlog, done, old. `Board`
  shows unknown statuses in To do.
- **UI.** No native dropdowns/date inputs/checkboxes: `Select`, `DatePicker`,
  `ColorPicker`, `Switch` (popovers are `Popover` + `usePopoverAnchor`, capture
  phase). Reuse before writing JSX: `Modal`/`ModalHead` (dialogs, Esc, label),
  `IconButton` (icon-only buttons), `Field` (labelled input), `Dot`,
  `CoursePill`, `Select`; hooks `useEscape`, `useOutsideClick`, `useTimeout`.
  Icons only in `Icons.tsx` (exceptions: the live timer ring `TimerGlyph`;
  `Logo` is `public/favicon.svg`). Styles in `src/index.css`, BEM-ish, every
  color/radius/font size from a variable (`:root` / `[data-theme='dark']`;
  `--urgent` follows `data-deadline`); shared bases (`.ghost-btn`, `.popover`,
  `.dot`) before per-component copies. Inline `style` only for runtime values
  (course colors, positions, progress). Descriptions via `Markdown.tsx`, never
  `dangerouslySetInnerHTML`; its links stop propagation.
- **Import/export.** Format in the README, parsed by `lib/importParse.ts`;
  `lib/exportTasks.ts` must stay parseable by it (extend and test both).
  `course:` maps to an existing course only on strong matches (score >= 65).
- **Dates** only through `lib/dateParse.ts` (`parseDateAt` / `parseDateText`,
  `fromISO` / `toLocalISO` / `shiftISO`) and `lib/dates.ts` (`daysUntil`, deadline state).

## Search bar

The bar is the app's command line with a nicer face. Every user action has a
primary way (a command in the bar) and a secondary way through the UI
(buttons, menus, the task sheet, settings). Both call the same
`SearchActions` / Workspace functions, never separate code paths. `SearchBar.tsx` only renders;
behavior is in `src/search`.

- **Tokens.** Query is `Token[]` (`tokens.ts`): text, pills (`command`,
  `text`, `course`, `task`, `date`) and `input`. A command's `params` are
  filled pills followed by one open `input` slot (zero-width space when empty,
  stripped on read; placeholder/ghost via CSS `::after`). A pill's identity is
  its position. Only `RichInput` renders/reads tokens; programmatic changes go
  through its `tokens` prop. Every change passes `autoPill` (alias + space →
  command pill; `withSlots` keeps one open slot). Backspace at the end =
  `backspaceAtEnd`. A course pill at index 0 scopes `tasks`/`links`/`semesters`
  in `useSearch`.
- **Modes.** With a command pill, the `Command` owns the result (preview row,
  slot candidates, `hint`s). Without, each `SearchSource` in `SOURCES` (order
  = group order) returns rows; `verbs` offers commands.
- **Enter/Tab.** Enter runs `onSelect` and resolves typed slot text to its top
  candidate (the preview shows exactly that, never an empty slot). Tab applies
  the highlighted row's `fill`; `ghost` is its completion.
- **Extending.** Resolve arguments only via `args.ts` / `candidatesFor`. New
  command: one file in `search/commands` with `params` and a `run` using
  `runSlots`, added to `COMMANDS`. App effects go through `SearchActions`,
  implemented once as `searchActions` in `Workspace.tsx` (no new SearchBar
  props). No eval: `calc.ts` stays a parser.
- **Docs.** Search changes update `SearchGuide.tsx` + `i18n/messages/guide.ts`,
  `sources/help.tsx` + `messages/help.ts` (both languages) and the README
  "Search bar" section.
- **Verify.** No test runner. Exercise commands with a throwaway `npx tsx`
  script (`autoPill([text('task ')])`, type into the `input` token, apply
  `fill`, `backspaceAtEnd`, `commandById(id).run(ctx, at)`, `onSelect` with
  stub actions). RichInput needs a browser check.

## Languages (i18n)

English and German, per device (`study-kanban.lang` in localStorage, default
= browser language), not in the vault. English is the source; German must be
complete.

- **Text.** Every user-visible string is a message in
  `src/i18n/messages/<area>.ts`, written as `defineMessages({ en }, { de })`:
  the `de` object must have exactly the keys of `en` (typecheck enforces it).
  Use `t('key', { name })` anywhere (components, jobs, search, lib); `rich()`
  for messages with `<b> <em> <code> <kbd>`; plurals are
  `{ one, other }` with `{count}`. Never concatenate translated fragments or
  build plurals with `+ 's'`: one message per sentence, with placeholders.
  New area: add its file to `catalog.ts` (lazy chunks register theirs with
  `registerMessages`, as `SearchGuide` does for `messages/guide.ts`).
- **Re-render.** `App` calls `useLang()`, so a language switch re-renders the
  whole tree and `t()` can be called inline. Anything that caches a translated
  string (`useMemo`, state, a module constant) must depend on `useLang()` or
  read it lazily: module-level constants hold message *keys* or getters
  (`STATUS_LABELS`, `DIET_LABELS`, `makeParam`, command `title`), never
  translated text.
- **Dates and numbers** go through `locale()` (`en-GB` / `de-DE`; `locale(true)`
  keeps the browser's own for English). Never hard-code `'en-GB'`.
- **Typed input is language-independent.** Commands, count/app keywords, date
  words, durations and import status words are accepted in English *and*
  German at all times (aliases in `search/commands`, `COUNTS`, `COMMANDS` in
  `sources/commands.tsx`, `lib/dateParse.ts`, `lib/duration.ts`,
  `lib/importParse.ts`). The UI language only chooses what is displayed and
  completed (`vocab()` in `search/args.ts`). A date pill's label must read back
  through `dateCandidates`, in both languages.
- **Seed data** (`seed.ts`) and the import prompt are messages too; user text
  (course/task names) is never translated.
- **Width.** German runs ~30% longer: keep island lobe texts (`short`, `text`)
  to about 9 characters, and check long labels in the sidebar and footer.
- **Verify.** `pnpm typecheck`, then a throwaway `tsx` script that sets
  `localStorage`/`navigator.languages` stubs before importing `src/i18n` (see
  the search section) and, for layout, the app in a browser in both languages
  (`VITE_LOCAL_ONLY=true pnpm dev`).

## Island (background jobs)

Any status, notice, progress or confirmation goes through the island; don't
build a toast, banner or ad-hoc popup. (The lock screen has no island: its
notice and form errors stay inline there, as do a dialog's field errors.)

- **Model.** A job is `{id, kind, state}` (`jobs/store.ts`). A `JobKind` has
  `view(state, now)` (folded glyph + text, colour, ARIA label, `ticking`,
  `finished`, `expiresAt`, `holds`, `priority`) and an `Expanded` component
  (`state`, `now`, `job.update/end/fold`; shell ≥ 70 px). Build expanded
  content from `jobs/ui.tsx` (`IslandButton(s)`, `IslandClock`,
  `IslandMessage`). App data via `useJobApp()` (tasks, courses, openTask,
  updateTask, setDeadlines, retrySync, resolveConflict); persisted jobs store
  ids only. Colors come from `ISLAND` (CSS tokens). New job: a kind in
  `src/jobs`, added to `KINDS`, started from an action, or kept alive by app
  state with `useStatusJob` (sync trouble, conflict).
- **Entering** (`startJob(kind, state, { show })`, or `notify()`): `folded`
  for background work (timers, focus); `expanded` for urgent feedback on what
  you just did (undo, task created); `announce` for things to notice (offline:
  opens when nothing is expanded and search is unfocused, folds after
  `ANNOUNCE_MS` unless hovered; sync trouble, conflict).
- **Behavior.** Front job = expanded, else finished, else highest `priority`,
  newest first; others are squares beside the bar (`bringToFront`). Ticks
  every 250 ms while `ticking`; chimes 3× on `finished` (`nextChime` is
  scheduled ahead in `lib/chime.ts`). Folded finished jobs end after 2.6 s,
  `expiresAt` jobs end unless hovered. A `holds` view (ringing timer) keeps
  the island open (`foldIsland()` refuses); other expanded starts queue
  (`queuedAt`, `waited`). Jobs persist per account in sessionStorage unless
  `ephemeral`. Focusing search folds the island; expanding closes the panel.
- **Motion.** CSS transitions on `.island--open/--pressed/--expanded/--folding`
  (grow springs, shrink doesn't). Front changes go through `handoff` (shrink
  with old content, grow with new); squares keep order (`arrange`) and shrink
  in place (`gone`); a takeover of an open island uses `swap`. Never swap
  content in an open shell otherwise.
- **Undo, not confirm.** Destructive changes go through `undoable()`: apply,
  then `notifyUndo` with `diffAppData(after, before)` (restored by
  `applyDelta`). `window.confirm` only for the irreversible (account deletion,
  signing out with unsynced edits).

## Configuration & secrets

- `wrangler.toml`: Worker, D1 `DB`, assets `./dist`. `[env.preview]`
  (`study-kanban-preview`, `preview_urls = true`) repeats its D1 block
  (bindings aren't inherited); until its placeholder `database_id` is set the
  preview workflow skips.
- `public/_headers`: CSP; allow any new external origin there.
- Secrets: `SERVER_SECRET` (>= 32 chars, peppers verifiers/sessions/decoy
  salts; rotating locks everyone out) and `INVITE_CODES` (comma-separated;
  unset = signup closed) via `wrangler secret put`. Preview: `wrangler versions
  secret put ... --env preview` with different values, then re-run Preview.
  Clear preview limits: `wrangler d1 execute study-kanban-preview --remote
  --env preview --command "DELETE FROM rate_limits"`.
- GitHub: `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit, D1: Edit, Account
  Settings: Read), `CLOUDFLARE_ACCOUNT_ID`; environments `production` /
  `preview`; pnpm pinned in `pnpm/action-setup`.
- Never put a credential in `VITE_*` (it ships in the bundle).
- `.wrangler/state/v3/d1` is the local DB; delete + re-migrate to reset.

## Gotchas

- New packages with install scripts go in `pnpm.onlyBuiltDependencies`. If
  the lockfile is frozen after a package.json change: `pnpm install
  --no-frozen-lockfile`.
- Schema change: `worker/migrations/NNNN_*.sql`, migrate local and remote
  before deploying. Tables: `users`, `sessions`, `vault_entries` (PK
  `user_id, seq`), `rate_limits`, `mensa_feeds` (a row per canteen; `mensa_cache`, `vaults`/`vault_deltas`
  unused).
- Wrong password = AES-GCM failure unwrapping the bundle
  (`WrongPasswordError`); a wrong auth key is 403 `invalid_credentials` (401
  means no session).
- Ed25519 needs Chrome 137+, Firefox 129+, Safari 17+.
- Free-plan 10 ms CPU: keep requests O(entry); validate ciphertext with
  `isBase64Text`, don't decode.
- Mensa: browser only calls `/api/mensa` (Cache API doesn't work on
  workers.dev, hence D1).
- Boot runs `purgeObsoleteStorage()` (pre-accounts keys).
