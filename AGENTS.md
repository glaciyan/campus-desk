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
| `pnpm typecheck`         | TypeScript check (`tsc --noEmit`) — covers `src/` and `worker/` |
| `pnpm build`             | Production frontend build into `dist/`        |
| `pnpm deploy`            | Deploy worker + `dist/` static assets         |

Typical change loop: edit → `pnpm typecheck` → `pnpm build` → `pnpm deploy`.
Deploying the frontend requires `dist/` to exist (`wrangler.toml` points the
assets at it), so always build before deploying.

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
    TaskCard/TableView/CalendarView/MensaView   task + canteen rendering
    TaskDialog/         create & edit (custom controls only)
    SettingsDialog      panes: General, Global links, per-semester courses/links,
                       Tasks import/export (ImportDialog is the embedded paste form)
    SecurityDialog/     account dialog: password change, lock, sign out, delete
    HistoryDialog       server version history + restore
    SearchBar.tsx       renders what src/search returns; keyboard + chip state
    RichInput.tsx       the bar's contenteditable: inline chips, ghost text, answer tag
    SearchGuide.tsx     full search documentation (hand-written, keep in sync)
    VaultGate.tsx       sign-in / sign-up screen
    Select/DatePicker/ColorPicker   custom dropdown-style controls (portaled)
    Markdown.tsx        inline markdown for descriptions (React nodes only)
    Icons.tsx           inline SVG icon set — add new icons to PATHS here
  search/               the search bar's logic (see "Search bar" below)
    index.ts            SOURCES order, useSearch, scoping, ghost/answer picking
    types.ts            SearchSource/SearchItem/SearchContext/SearchActions/InlinePin
    chips.ts            chip helpers (date/status chips, positions, stripping)
    quickTask.ts        parser for `task Title, course date status`
    calc.ts             calculator (recursive descent, no eval)
    score.ts            fuzzy scoring, course abbreviation matching
    mensaQuery.ts       `mensa` query language
    sources/            one file per source (links, courses, tasks, mensa,
                       newTask, taskActions, commands, coursePin, calculator,
                       dateMath, counts, help)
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
    dateParse.ts        natural-language dates (import `due:`, quick-add, search)
    importParse.ts      parser for the line-based import format
    exportTasks.ts      serializer producing import-compatible text
    links.ts/mensa.ts   link helpers; canteen feed client (useMensa)
    sort.ts             table ordering (open -> done -> old, by deadline)
    dates.ts            overdue/due-soon logic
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
  hash`. 409 -> fetch entries since our head and auto-merge when the edits
  touch disjoint entities; overlapping edits, rollbacks/forks and failed
  integrity checks raise the banner (`ConflictInfo.reason`) — never silently
  overwrite either side. While the banner is up, autosave and pull pause.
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
  default; table sorting puts open tasks first, then done, then old).
- **Descriptions render inline markdown** via `Markdown.tsx` (bold, italic,
  code, links). It emits React nodes only — never `dangerouslySetInnerHTML`.
  Links stop propagation so they don't open the edit dialog.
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

- **Sources.** A source (`SearchSource`) is one file in `search/sources` plus an
  entry in `SOURCES` (`search/index.ts`; order = group order). It can provide
  `search` (rows), `ghosts` (gray completions), `answer` (inline gray result
  tag), `chip` (default outcome label for its rows) and `useData` (lazy data,
  called every render in stable order). `hideWhenScoped` hides it while a course
  scope chip is set.
- **Actions.** Anything a row does to the app goes through `SearchActions`
  (`search/types.ts`), implemented once as `searchActions` in `Workspace.tsx`.
  Add an action there, not as a new SearchBar prop.
- **Chips.** `InlinePin` kinds: `course`, `task`, `date`, `status`. A chip's
  `title` is the text it occupies in the query string, so sources still get a
  plain string plus `ctx.chips`; parsers must remove chip titles from the text
  they parse (`stripChips`) and use the chip's value (`id`) instead. Course and
  task arguments must be chips (free text only produces suggestion rows,
  `complete` + `inline` on a `SearchItem`); dates and statuses may also be
  typed. One chip per kind. `RichInput` is the only component that renders them
  and reads them back from the DOM on input; programmatic changes go through
  `value` + `chips` props. The `@course` scope chip is separate state in
  `SearchBar` and is applied once in `useSearch` (it narrows `tasks`, `links`,
  `semesters`), so sources need no scope logic.
- **Keep docs in sync.** When search behavior changes, update
  `components/SearchGuide.tsx`, the topic list in `sources/help.tsx` and the
  README "Search bar" section.
- **No eval.** Quick answers use `search/calc.ts`; keep it a parser.
- **Verifying.** There is no test runner. Parsers (`quickTask`, `calc`,
  `dateParse`, `importParse`, `dateMath`) are pure: exercise them with a throwaway
  `npx tsx` script. The rich input needs a browser check (caret around chips,
  Tab accept, paste); typecheck alone does not cover it.

## Configuration & secrets

- `wrangler.toml` — Worker name, D1 binding (`DB`), real `database_id`,
  static assets from `./dist`.
- `public/_headers` — CSP and security headers for the static assets (copied
  into `dist/`). New external origins (fonts, APIs) must be allowed there.
- `.dev.vars` (gitignored, template `.dev.vars.example`) — local secrets.
- Production secrets: `wrangler secret put SERVER_SECRET` (>= 32 chars; peppers
  auth verifiers, session hashes and decoy salts — rotating it locks everyone
  out) and `wrangler secret put INVITE_CODES` (comma-separated; signup closed
  when unset).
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
