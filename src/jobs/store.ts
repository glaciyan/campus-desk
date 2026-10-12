import { useSyncExternalStore, type ReactNode } from 'react';
import { uid } from '../seed';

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

export interface ExpandedProps<S> {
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
}

export interface JobKind<S> {
  id: string;
  view: (state: S, now: number) => JobView;
  /**
   * The expanded island's content, below the bar inside the black shell. The
   * kind decides everything in it (src/jobs/ui.tsx has the shared pieces).
   */
  Expanded: (props: ExpandedProps<S>) => ReactNode;
  /** Height of the expanded content in px (default 70). */
  expandedHeight?: number;
}

let jobs: readonly Job[] = [];
/** The job the island shows expanded, if any. */
let expanded: string | null = null;
let storageKey: string | null = null;
const listeners = new Set<() => void>();

function commit(next: readonly Job[]) {
  jobs = next;
  if (expanded && !next.some((j) => j.id === expanded)) expanded = null;
  const saved = next.filter((j) => !j.ephemeral);
  try {
    if (storageKey && saved.length) sessionStorage.setItem(storageKey, JSON.stringify(saved));
    else if (storageKey) sessionStorage.removeItem(storageKey);
  } catch {
    // Storage full or blocked: the jobs still run for this page.
  }
  listeners.forEach((l) => l());
}

/** Loads the jobs of one account (Workspace mount). */
export function openJobs(owner: string) {
  storageKey = `study-kanban.jobs.${owner}`;
  let saved: unknown = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
  } catch {
    saved = null;
  }
  jobs = Array.isArray(saved) ? saved.filter((j): j is Job => typeof j?.id === 'string' && typeof j?.kind === 'string') : [];
  listeners.forEach((l) => l());
}

/** Hides them again (lock, sign out); they come back on the next unlock in this tab. */
export function closeJobs() {
  storageKey = null;
  jobs = [];
  expanded = null;
  listeners.forEach((l) => l());
}

export interface StartOptions {
  /** End the running jobs of the same kind first (one timer at a time). */
  replace?: boolean;
  /** Pop the island open on it (a notice). */
  expand?: boolean;
  /** Keep it out of sessionStorage (state with callbacks). */
  ephemeral?: boolean;
}

export function startJob<S>(kind: JobKind<S>, state: S, { replace = false, expand = false, ephemeral = false }: StartOptions = {}): string {
  const id = uid('job');
  const job: Job = { id, kind: kind.id, state, ...(ephemeral && { ephemeral }) };
  if (expand) expanded = id;
  commit([...jobs.filter((j) => !replace || j.kind !== kind.id), job]);
  return id;
}

/** Shows the job in the expanded island, or folds it (null). */
export function expandJob(id: string | null) {
  if (id === expanded || (id && !jobs.some((j) => j.id === id))) return;
  expanded = id;
  listeners.forEach((l) => l());
}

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
