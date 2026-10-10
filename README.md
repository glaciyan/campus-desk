# Study Kanban

University todo app with an Airtable-inspired Kanban board (To do / Doing Today /
Done), drag & drop, semester-based course management, deadline highlighting, a
light/dark theme, task search, table view, confetti when a task is completed,
and end-to-end encrypted sync to a Cloudflare Worker backed by D1.

## Stack

- Vite + React 19 + TypeScript
- @dnd-kit for drag & drop, canvas-confetti for the done animation
- WebCrypto for E2EE: password -> PBKDF2-SHA256 (600k iterations) -> AES-256-GCM
- Cloudflare Worker + D1 for encrypted vault storage (server sees only ciphertext)

## Run locally

```sh
pnpm install

# 1. Start the worker (needs the D1 migration applied once)
pnpm db:migrate:local
pnpm dev:worker          # serves the API on http://localhost:8787

# 2. Start the frontend (in a second terminal)
cp .env.example .env.local
pnpm dev                 # serves the app on http://localhost:5173
```

`.env.local` points the frontend at the worker (`VITE_API_URL`,
`VITE_API_TOKEN`). The token must match `WRITE_TOKEN` in `.dev.vars`. Without
these variables the app runs fully offline with the encrypted vault in
localStorage.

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

- Kanban and table views with drag & drop, animated card movement, resizable
  table columns (persisted)
- Airtable-style layout: collapsible sidebar, search, dark/light theme
- Task fields: title, description, deadline, status, course (optional); descriptions
  render inline markdown (bold, italic, code, clickable links)
- Deadline highlighting: overdue in red, due within 3 days in amber
- Semesters with editable course lists and per-course colors
- End-to-end encryption: the password never leaves the browser; wrong
  passwords are rejected via GCM auth failure. First run migrates existing
  plaintext data, later runs show an unlock screen; the derived key is cached
  in sessionStorage so reloads are silent, and the lock button clears it
- Password change re-encrypts the vault (Security dialog in the sidebar)
- Server sync: the worker stores only the encrypted vault; writes are guarded
  by a token and use optimistic concurrency (409 on version mismatch). When
  the worker is unreachable the app falls back to the localStorage cache
- Multi-device editing: on tab focus the app flushes pending edits and pulls
  the server version; stale tabs adopt newer data silently. When both a device
  and the server have diverged, an amber banner offers an explicit choice
  (keep my changes / load their version) instead of silently losing edits.
  Tab switches and hides flush unsaved changes immediately (keepalive request)

## Importing tasks

The **Import** button in the top bar opens a paste box for bulk task creation.
One task per line, fields separated by `|`:

```
Title | semester: SemesterName | course: CourseName | due: 2026-10-20 | status: todo | desc: Notes
```

- **Title** (required): everything before the first `|`.
- `semester:` semester name, matched case-insensitively; created if missing.
  Defaults to the active semester.
- `course:` course name, matched case-insensitively against the active
  semester's courses. Unknown courses are created automatically with the next
  free color. If omitted, the task has no course.
- `due:` deadline as `YYYY-MM-DD`, or the keywords `today` / `tomorrow`.
- `status:` one of `todo` (default), `doing` / `in progress`, `done`, or `old`.
- `desc:` description (aliases: `description:`, `notes:`). Supports inline
  markdown: `**bold**`, `*italic*`, ``code``, `[label](https://url)` and bare URLs.
- Blank lines and lines starting with `#` are ignored.
- The `|` delimiter cannot appear inside values.
- Any line with an error blocks the import and is reported with its line
  number; valid input imports exactly what was parsed.

The **Export** button next to Import downloads every task (across all
semesters) as a file in this format, so exports can be re-imported. Export is
slightly lossy: newlines become spaces, `|` becomes `¦`, and course colors and
task ids/order are not preserved.

Example:

```
Problem set 4 | course: Analysis | due: 2026-10-15
# comment lines are ignored
Prepare tutorial | course: Programming | due: tomorrow | status: doing | desc: Slides for week 7
Buy lab notebook
```

## API

| Route        | Method | Description                                                       |
| ------------ | ------ | ----------------------------------------------------------------- |
| `/health`    | GET    | Liveness probe                                                    |
| `/vault`     | GET    | `?since=N`: what changed since revision N, or 404 if no vault yet |
| `/vault`     | PUT    | Append a delta or replace the snapshot, headers `X-Auth-Token`, `X-Vault-Revision` |

The server stores the latest encrypted snapshot plus an append-only log of
individually encrypted deltas. `GET ?since=N` returns the snapshot only when
the client is behind it, plus every delta with `seq > N` — a client that is up
to date downloads nothing but the new edits. A PUT body is either
`{ kind: 'delta', iv, ciphertext }` (appends, increments the revision) or
`{ kind: 'snapshot', salt, iterations, iv, ciphertext }` (replaces the snapshot
and clears the log; used for the first write, compaction, and password
changes). `X-Vault-Revision` must contain the revision the write is based on
(0 to create); a mismatch returns 409 with the server's current revision.

The server only ever sees ciphertext — deltas are computed and encrypted in
the browser, so the server can never inspect or merge them. Clients apply
deltas locally; edits on different devices merge automatically unless they
touch the same task/semester, which surfaces the conflict banner.

## Deploy

Already deployed to https://study-kanban.glcywork.workers.dev (Worker serves
both the API and the built frontend from the same origin). To ship changes:

```sh
pnpm build      # frontend (uses .env.production: same-origin API + token)
pnpm deploy     # worker + dist/ static assets
```

The D1 database (id in wrangler.toml) and the WRITE_TOKEN secret are already
provisioned. Redeploying the frontend with a new token requires updating both
`wrangler secret put WRITE_TOKEN` and `.env.production`.
