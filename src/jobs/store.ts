import { createContext, useContext, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import type { Sound } from '../lib/chime';
import { storageGetJson, storageRemove, storageSetJson } from '../lib/storage';
import { uid } from '../seed';
import type { Course, Task } from '../types';

/**
 * Background jobs shown in the island behind the search bar
 * (components/Island.tsx). A job is plain data (its kind's id and a JSON
 * state), so the list survives a reload: it is kept in sessionStorage per
 * account, like the unwrapped vault keys, and never synced. Everything a job
 * shows and does comes from its kind (registered in ./index.ts).
 *
 * Folded, the island shows a glyph and a short text in two lobes that grow out
 * of the bar's ends; a click on either drops it down into the expanded island
 * with the job's controls and a large value. To add a job: write a JobKind
 * (see ./timer.tsx), add it to KINDS, and start it with startJob from an
 * action (SearchActions in Workspace.tsx).
 */

export interface Job {
  id: string;
  kind: string;
  state: unknown;
  /** Not saved for reloads (a notice: its state may hold callbacks). */
  ephemeral?: boolean;
  /** Since when it waits for a held island (urgent, started while a timer rings); its expiry waits too. */
  queuedAt?: number;
  /** How long it waited before it opened; the island adds this to the view's `expiresAt`. */
  waited?: number;
}

/** What a job's expanded content can do to its job. */
export interface JobHandle<S> {
  /** Replaces the job's state. */
  update: (state: S) => void;
  /** Ends the job (the island folds away if nothing else runs). */
  end: () => void;
  /** Folds the island back to its lobes; the job keeps running. */
  fold: () => void;
}

interface ExpandedProps<S> {
  state: S;
  /** The time this render is for (the island re-renders while `ticking`). */
  now: number;
  job: JobHandle<S>;
}

/** What the folded island shows for a job at a moment. */
export interface JobView {
  /** Left lobe: 24px glyph (the timer's ring). */
  glyph: ReactNode;
  /** Right lobe: "14:52", "Done". */
  text: string;
  textColor: string;
  /** The job's colour, as `--job-color` for the expanded content. */
  color: string;
  /** For screen readers, on the lobes and the expanded group ("Timer, 14:52 left"). */
  label: string;
  /** Changes with the clock: the island re-renders every few hundred ms while it is shown. */
  ticking?: boolean;
  /**
   * Over: the island chimes and shows it; folded, it ends after a moment;
   * expanded, it stays until the island folds (which ends it) or the content acts.
   */
  finished?: boolean;
  /** The job ends by itself at this time (not while the pointer rests on the island). */
  expiresAt?: number;
  /** Changes when something worth a chime happens while running (a pomodoro switching phase). "kind:n"; the part before the colon picks the chime. */
  cue?: string;
  /**
   * When the next chime is due while running (a timer's end, a pomodoro's next
   * switch). The island schedules it ahead on the audio clock, so it rings on
   * time even in a background tab; `finished`/`cue` then stay quiet for it.
   */
  nextChime?: { at: number; sound: Sound };
  /** Finishing opens the island (a focus session asks what's next). */
  expandOnFinish?: boolean;
  /**
   * Expanded, it stays until its own buttons act or it expires: a click outside, Esc or the
   * search do not fold it (a timer ringing).
   */
  holds?: boolean;
  /**
   * Which job the folded island shows when several run (higher first, then
   * newest; default 0). A status like sync uses a negative one so it never
   * hides a running timer.
   */
  priority?: number;
}

/**
 * What expanded content may read and do in the app (Workspace provides it).
 * Persisted jobs keep only ids in their state and look everything else up
 * here, so no task titles end up in sessionStorage.
 */
export interface JobApp {
  tasks: Task[];
  courseById: Map<string, Course>;
  openTask: (task: Task) => void;
  /** Like any task edit (marking done celebrates). */
  updateTask: (id: string, patch: Partial<Omit<Task, 'id'>>) => void;
  /** Gives several tasks one deadline, with an undo notice. */
  setDeadlines: (ids: string[], deadline: string) => void;
  /** Moves Backlog tasks to To do, with an undo notice. */
  pullToTodo: (ids: string[]) => void;
  /** Pushes unsynced edits now. */
  retrySync: () => void;
  /** Settles a sync conflict: keep this device's copy or load the server's. */
  resolveConflict: (keep: 'mine' | 'theirs') => void;
}

export const JobAppContext = createContext<JobApp | null>(null);

/** The app, for a kind's Expanded component (always rendered inside Workspace). */
export function useJobApp(): JobApp {
  const app = useContext(JobAppContext);
  if (!app) throw new Error('useJobApp outside JobAppContext');
  return app;
}

export interface JobKind<S> {
  id: string;
  view: (state: S, now: number) => JobView;
  /**
   * The expanded island's content, below the bar inside the black shell. The
   * kind decides everything in it (src/jobs/ui.tsx has the shared pieces);
   * the shell grows to its height (at least 70px).
   */
  Expanded: (props: ExpandedProps<S>) => ReactNode;
}

let jobs: readonly Job[] = [];
/** The job the island shows expanded, if any. */
let expanded: string | null = null;
/** When the expanded job is an announcement: the time it folds by itself. */
let foldAt: number | null = null;
/**
 * Jobs waiting for the island: announcements (something else is expanded, or the search has
 * focus; `ms` = how long they stay) and urgent jobs started while a job holds it (`ms` null:
 * they stay until they end or are folded). Urgent ones go first.
 */
let queue: readonly { id: string; ms: number | null }[] = [];
/** An expanded job whose view `holds` the island (the island keeps this up to date). */
let held: string | null = null;

/** How long an announcement stays expanded before it folds into the background. */
const ANNOUNCE_MS = 4500;
let storageKey: string | null = null;
const listeners = new Set<() => void>();

function commit(next: readonly Job[]) {
  jobs = next;
  if (expanded && !next.some((j) => j.id === expanded)) {
    expanded = null;
    foldAt = null;
  }
  if (queue.some((q) => !next.some((j) => j.id === q.id))) queue = queue.filter((q) => next.some((j) => j.id === q.id));
  const saved = next.filter((j) => !j.ephemeral);
  if (storageKey && saved.length) storageSetJson(storageKey, saved, 'session');
  else if (storageKey) storageRemove(storageKey, 'session');
  listeners.forEach((l) => l());
}

/** Loads the jobs of one account (Workspace mount). */
export function openJobs(owner: string) {
  storageKey = `study-kanban.jobs.${owner}`;
  const saved = storageGetJson<unknown>(storageKey, 'session');
  jobs = Array.isArray(saved) ? saved.filter((j): j is Job => typeof j?.id === 'string' && typeof j?.kind === 'string') : [];
  listeners.forEach((l) => l());
}

/** Hides them again (lock, sign out); they come back on the next unlock in this tab. */
export function closeJobs() {
  storageKey = null;
  jobs = [];
  expanded = null;
  foldAt = null;
  queue = [];
  listeners.forEach((l) => l());
}

/**
 * How a job enters the island:
 * - folded: in the background (a timer): its lobes, or a square behind others.
 * - expanded: urgent, about what you just did (undo, task created): opens at
 *   once, over anything else, and stays until it ends or is folded. While a job
 *   holds the island (a timer ringing) it waits and opens when the hold ends; its
 *   expiry starts then.
 * - announce: something you must notice but not act on now (offline): opens
 *   for a few seconds, then folds to wherever its priority puts it. It waits
 *   while something else is expanded or the search has focus.
 */
export type Show = 'folded' | 'expanded' | 'announce';

interface StartOptions {
  /** End the running jobs of the same kind first (one focus session at a time). */
  replace?: boolean;
  show?: Show;
  /** Keep it out of sessionStorage (state with callbacks). */
  ephemeral?: boolean;
}

/** Whether an expanded job holds the island (JobView.holds): urgent jobs wait for it. */
const isHeld = () => held !== null && held === expanded;

/** Queues an urgent job behind the hold, after other urgent ones and before announcements. */
function queueUrgent(id: string) {
  const rest = queue.filter((q) => q.id !== id);
  const at = rest.findIndex((q) => q.ms !== null);
  queue = at < 0 ? [...rest, { id, ms: null }] : [...rest.slice(0, at), { id, ms: null }, ...rest.slice(at)];
}

export function startJob<S>(kind: JobKind<S>, state: S, { replace = false, show = 'folded', ephemeral = false }: StartOptions = {}): string {
  const id = uid('job');
  let job: Job = { id, kind: kind.id, state, ...(ephemeral && { ephemeral }) };
  if (show === 'expanded' && isHeld()) {
    // A ringing timer keeps the island: this opens once it is dismissed, with its full time.
    queueUrgent(id);
    job = { ...job, queuedAt: Date.now() };
  } else if (show === 'expanded') {
    // An announcement it interrupts gets the rest of its turn afterwards.
    if (expanded && foldAt !== null) queue = [{ id: expanded, ms: Math.max(1500, foldAt - Date.now()) }, ...queue];
    expanded = id;
    foldAt = null;
  } else if (show === 'announce') {
    queue = [...queue, { id, ms: ANNOUNCE_MS }];
  }
  commit([...jobs.filter((j) => !replace || j.kind !== kind.id), job]);
  return id;
}

/**
 * Keeps one job of `kind` running for as long as `state` is not null (a status the app
 * reports, like sync trouble); changes to `state` update it. `state` must be plain data.
 */
export function useStatusJob<S>(kind: JobKind<S>, state: S | null, options: StartOptions) {
  const id = useRef<string | null>(null);
  useEffect(() => {
    if (state === null) {
      if (id.current) endJob(id.current);
      id.current = null;
    } else if (id.current && jobExists(id.current)) setJobState(id.current, state);
    else id.current = startJob(kind, state, options);
    // Keyed on the state's content: `state` may be a new object every render.
  }, [JSON.stringify(state)]);
}

/** Shows the job in the expanded island (it stays: the user asked), or folds it (null). */
export function expandJob(id: string | null) {
  if ((id === expanded && foldAt === null) || (id && !jobs.some((j) => j.id === id))) return;
  expanded = id;
  foldAt = null;
  listeners.forEach((l) => l());
}

/** The island reports the expanded job that holds it (JobView.holds), or null. */
export function holdIsland(id: string | null) {
  held = id;
}

/**
 * Folds the island because something else wants the space (a click outside, Esc, the search).
 * A job that holds it stays: false then.
 */
export function foldIsland(): boolean {
  if (held && held === expanded) return false;
  expandJob(null);
  return true;
}

/**
 * Opens the next waiting job (the island calls it when it is free): an urgent job that waited
 * for a hold, else an announcement. False if none.
 */
export function nextAnnouncement(): boolean {
  const next = queue.find((q) => jobs.some((j) => j.id === q.id));
  queue = queue.filter((q) => q !== next && jobs.some((j) => j.id === q.id));
  if (!next) return false;
  const now = Date.now();
  expanded = next.id;
  foldAt = next.ms === null ? null : now + next.ms;
  // What waited for the island gets its whole time from now on.
  commit(
    jobs.map((j) => {
      if (j.id !== next.id || j.queuedAt === undefined) return j;
      const { queuedAt, ...rest } = j;
      return { ...rest, waited: (j.waited ?? 0) + now - queuedAt };
    }),
  );
  return true;
}

/**
 * A click on a square: the job trades places with the one in front (`front`),
 * so it takes the front's place in the order and the front job drops into the
 * square it came from; then it expands. Without `front` it just becomes the
 * newest.
 */
export function bringToFront(id: string, front?: string) {
  const at = jobs.findIndex((j) => j.id === id);
  if (at < 0) return;
  if (isHeld() && id !== held) {
    // A timer finishing behind a ringing one waits its turn (squares are inert meanwhile).
    queueUrgent(id);
    commit(jobs.map((j) => (j.id === id && j.queuedAt === undefined ? { ...j, queuedAt: Date.now() } : j)));
    return;
  }
  expanded = id;
  foldAt = null;
  const other = front && front !== id ? jobs.findIndex((j) => j.id === front) : -1;
  if (other < 0) {
    commit([...jobs.filter((j) => j.id !== id), jobs[at]]);
    return;
  }
  const next = [...jobs];
  [next[at], next[other]] = [next[other], next[at]];
  commit(next);
}

const jobExists = (id: string) => jobs.some((j) => j.id === id);

export function setJobState(id: string, state: unknown) {
  commit(jobs.map((j) => (j.id === id ? { ...j, state } : j)));
}

export function endJob(id: string) {
  commit(jobs.filter((j) => j.id !== id));
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The running jobs, oldest first. */
export const useJobs = () => useSyncExternalStore(subscribe, () => jobs);

/** The id of the job shown expanded, or null. */
export const useExpandedJob = () => useSyncExternalStore(subscribe, () => expanded);

/** When the expanded announcement folds by itself (null: it stays). */
export const useFoldAt = () => useSyncExternalStore(subscribe, () => foldAt);

/** How many jobs wait for the island (announcements, urgent jobs behind a hold). */
export const useQueuedAnnouncements = () => useSyncExternalStore(subscribe, () => queue.length);
