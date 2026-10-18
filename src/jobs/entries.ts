import { kindOf } from './index';
import type { Job, JobKind, JobView } from './store';

/** A job with its kind and what the kind shows for it right now. */
export interface Entry {
  job: Job;
  kind: JobKind<unknown>;
  view: JobView;
}

export function entriesOf(jobs: readonly Job[], now: number): Entry[] {
  return jobs.flatMap((job) => {
    const kind = kindOf(job);
    return kind ? [{ job, kind, view: kind.view(job.state, now) }] : [];
  });
}

/** Highest priority first, newest first within one. */
export const ranked = (entries: Entry[]) => [...entries].reverse().sort((a, b) => (b.view.priority ?? 0) - (a.view.priority ?? 0));

export function pick(entries: Entry[], expandedId: string | null): Entry | null {
  return entries.find((e) => e.job.id === expandedId) ?? entries.find((e) => e.view.finished) ?? ranked(entries)[0] ?? null;
}

/** Squares beside the bar (more would crowd it; the rest come forward as these end). */
export const MAX_SQUARES = 4;

/**
 * The squares in the order they already have (`prev`, ids), so none jumps when the front
 * changes. `ranked` decides only where a new square goes: into the slot of the square that is
 * merging into the island (the front job drops into the square it came from) unless a square
 * behind that has a higher priority (offline stays at the back), else before the first square
 * that ranks below it. `gone` squares (their job ended) keep their slot while they leave.
 */
export function arrange(ranked: Entry[], prev: readonly string[], merging: Entry | null, gone: readonly Entry[]): Entry[] {
  const byId = new Map(ranked.map((e) => [e.job.id, e]));
  for (const e of gone) byId.set(e.job.id, e);
  if (merging) byId.set(merging.job.id, merging);
  const order = prev.flatMap((id) => byId.get(id) ?? []);
  const rank = (e: Entry) => (e === merging ? -1 : ranked.indexOf(e));
  const priority = (e: Entry) => e.view.priority ?? 0;
  for (const e of ranked) {
    if (order.includes(e)) continue;
    const m = merging ? order.indexOf(merging) : -1;
    if (m >= 0 && order.slice(m + 1).every((o) => priority(o) <= priority(e))) {
      order.splice(m + 1, 0, e);
      continue;
    }
    const below = order.findIndex((o) => rank(o) > rank(e));
    order.splice(below >= 0 ? below : order.length, 0, e);
  }
  return order;
}
