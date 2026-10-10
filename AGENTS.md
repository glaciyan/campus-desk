# Working on Study Kanban

University Kanban todo app (React SPA) with end-to-end encryption and an
encrypted vault synced to a Cloudflare Worker backed by D1. The server only ever
stores ciphertext; all decryption happens in the browser.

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
pnpm db:migrate:local       # once, or after adding a migration
pnpm dev:worker             # terminal 1 (uses WRITE_TOKEN from .dev.vars)
cp .env.example .env.local  # once; token must match .dev.vars
pnpm dev                    # terminal 2
```

Without `VITE_API_URL`/`VITE_API_TOKEN` set, the app runs fully offline against
the encrypted vault in localStorage — the Worker is optional at runtime.

## Layout

```
src/
  App.tsx               gate: crypto session, sync core, conflict handling
  components/
    Workspace.tsx       the whole app UI once unlocked; ALL data mutations
    Board/Column/       kanban drag & drop (@dnd-kit), collapsible columns
    TaskCard/TableView  task rendering (markdown in descriptions)
    TaskDialog/         create & edit (custom controls only)
    ImportDialog/       bulk paste import (see README format docs)
    CourseManager/      semesters + courses, per-course colors
    SecurityDialog/     password change
    VaultGate.tsx       setup/unlock screen
    Select/DatePicker/ColorPicker   custom dropdown-style controls (portaled)
    Markdown.tsx        inline markdown for descriptions (React nodes only)
    Icons.tsx           inline SVG icon set — add new icons to PATHS here
  lib/
    crypto.ts           PBKDF2-SHA256 -> AES-256-GCM, the whole vault blob
    vault.ts            encrypted vault persistence in localStorage
    keycache.ts         derived key cached in sessionStorage (not the password)
    remote.ts           fetch/push of the vault; 409 -> SyncConflictError
    sync.ts              id-keyed diff/apply/overlap for encrypted delta sync
    importParse.ts      parser for the line-based import format
    exportTasks.ts      serializer producing import-compatible text
    sort.ts             table ordering (open -> done -> old, by deadline)
    dates.ts            overdue/due-soon logic
    usePopover.ts       popover anchor hook shared by all custom controls
worker/
  index.ts              GET/PUT /vault (snapshot + delta log), token guard,
                       optimistic concurrency on revisions
  migrations/           D1 SQL migrations
```

## Architecture rules to preserve

- **Single encrypted vault, granular transfer.** The whole `AppData` (tasks +
  semesters + courses) stays one logical vault encrypted client-side; the
  server only ever stores ciphertext. It holds the latest encrypted snapshot
  plus an append-only log of individually encrypted deltas. Deltas are
  computed id-keyed (`src/lib/sync.ts`) and encrypted in the browser — the
  server can never inspect or merge them, only store and replay. Never send
  plaintext to the server. All crypto goes through `src/lib/crypto.ts`.
- **All task mutations** happen inside `Workspace.tsx` via the `update()`
  helper (wraps `setData`); App detects dirtiness there and the debounced
  autosave in `App.tsx` diffs against the last-synced base (`baseRef`),
  encrypts only what changed, and pushes. Don't mutate `data` directly.
- **Autosave** is debounced (600 ms) and paused during card drags
  (`onDraggingChange` from Board). Keep it that way — one network request per
  settled change, not per dragover.
- **Optimistic concurrency:** `versionRef` holds the server `revision` the
  local state is based on. `pushRemoteDelta`/`pushRemoteSnapshot` send it as
  `X-Vault-Revision`; 409 -> fetch deltas since our revision and auto-merge
  when the edits touch disjoint entities; only overlapping edits raise the
  conflict banner (keep mine / load theirs) — never silently overwrite either
  side. Snapshot pushes (first save, compaction, password change, keep-mine)
  replace the snapshot and clear the delta log.
- **Passwords:** derived key may be cached (sessionStorage), the master
  password is never persisted or sent. Password change re-encrypts with a new
  salt and updates the session cache.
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
  import — if you extend one, extend and test the other.

## Configuration & secrets

- `wrangler.toml` — Worker name, D1 binding (`DB`), real `database_id`,
  static assets from `./dist`.
- `.dev.vars` (gitignored) — local `WRITE_TOKEN`.
- `wrangler secret put WRITE_TOKEN` — production token.
- `.env.production` (gitignored) — build-time `VITE_API_URL` (empty = same
  origin) and `VITE_API_TOKEN`. Changing the write token means updating both
  the secret and this file, then rebuilding and redeploying.
- `.wrangler/` — local dev state (D1 sqlite). Deleting `.wrangler/state/v3/d1`
  resets the local vault DB; re-run `pnpm db:migrate:local` afterwards.

## Gotchas

- Use pnpm, not npm/yarn. `pnpm.onlyBuiltDependencies` allowlists build
  scripts (esbuild, workerd, wrangler) — new packages with install scripts
  need adding there.
- pnpm runs with a frozen lockfile by default in some setups; if `pnpm install`
  complains after changing package.json, use `pnpm install --no-frozen-lockfile`.
- Adding a D1 schema change: create `worker/migrations/NNNN_*.sql`, then run
  both `pnpm db:migrate:local` and `pnpm db:migrate:remote` before deploying.
- The vault is one row keyed `id='default'` plus the `vault_deltas` log.
  There is no delete endpoint; to reset production data, delete both via the
  D1 console. A snapshot push clears the delta log automatically.
- Wrong-password detection relies on AES-GCM auth failure (throws
  `WrongPasswordError`). If a remote vault cannot be decrypted with the local
  key (password changed elsewhere), the app keeps local state instead of
  clobbering it.
- First run migrates legacy plaintext data (`study-kanban.v1` in localStorage)
  into the encrypted vault and deletes the plaintext copy.
