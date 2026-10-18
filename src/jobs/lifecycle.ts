import { useEffect, useLayoutEffect, useRef, type MutableRefObject } from 'react';
import type { Entry } from './entries';
import { kindOf } from './index';
import { endJob, expandJob, holdIsland, nextAnnouncement, type Job } from './store';

/** How long a finished job stays folded before the island lets it go. */
const LINGER_MS = 2600;
/** After the pointer leaves, a notice that already expired still stays this long. */
const GRACE_MS = 1500;

/**
 * What keeps the island's jobs moving without the user: finished jobs go, notices expire, an
 * announcement folds, waiting announcements open, a holding job keeps the island open.
 * `leftAt` is when the pointer last left the island (a notice never ends right under it).
 */
export function useJobLifecycle({
  jobs,
  entries,
  expandedId,
  foldAt,
  queued,
  handingOff,
  hovered,
  leftAt,
  holding,
}: {
  jobs: readonly Job[];
  entries: Entry[];
  expandedId: string | null;
  foldAt: number | null;
  queued: number;
  handingOff: boolean;
  hovered: boolean;
  leftAt: MutableRefObject<number>;
  /** Id of the expanded job whose view `holds` the island, if any. */
  holding: string | null;
}) {
  // Folded, a finished job goes after a moment; expanded, it waits for the fold; one waiting for a
  // held island (a timer finishing behind a ringing one) waits for its turn.
  const lingerKey = entries
    .filter((e) => e.view.finished && e.job.queuedAt === undefined)
    .map((e) => e.job.id)
    .join(' ');
  useEffect(() => {
    const ids = lingerKey.split(' ').filter((id) => id && id !== expandedId);
    if (!ids.length) return;
    const t = setTimeout(() => ids.forEach(endJob), LINGER_MS);
    return () => clearTimeout(t);
  }, [lingerKey, expandedId]);

  // Folding a finished job ends it.
  const wasExpanded = useRef<string | null>(null);
  useEffect(() => {
    const prev = wasExpanded.current;
    wasExpanded.current = expandedId;
    if (!prev || prev === expandedId) return;
    const job = jobs.find((j) => j.id === prev);
    const kind = job && kindOf(job);
    if (job && kind?.view(job.state, Date.now()).finished) endJob(prev);
  }, [expandedId, jobs]);

  // Jobs that expire (notices) end on time, but never under the pointer. One that waited for a
  // held island counts from when it opened.
  const expiries = entries.flatMap((e) =>
    e.view.expiresAt && e.job.queuedAt === undefined ? [[e.job.id, e.view.expiresAt + (e.job.waited ?? 0)] as const] : [],
  );
  const expiryKey = expiries.map(([id, at]) => `${id}:${at}`).join(' ');
  useEffect(() => {
    if (!expiries.length || hovered) return;
    const now = Date.now();
    const grace = leftAt.current + GRACE_MS;
    const next = Math.max(Math.min(...expiries.map(([, at]) => at)), grace);
    const t = setTimeout(() => {
      const at = Date.now();
      expiries.forEach(([id, end]) => end <= at + 50 && endJob(id));
    }, Math.max(0, next - now));
    return () => clearTimeout(t);
    // Reruns when the expiries or the hover change (expiryKey), not on every render.
  }, [expiryKey, hovered]);

  // An announcement folds by itself on time, but not while the pointer rests on the island.
  useEffect(() => {
    if (!foldAt || !expandedId || hovered) return;
    const at = Math.max(foldAt, leftAt.current + GRACE_MS);
    const t = setTimeout(() => expandJob(null), Math.max(0, at - Date.now()));
    return () => clearTimeout(t);
  }, [foldAt, expandedId, hovered]);

  // Waiting announcements open once nothing is expanded and the search is not in use
  // (opening would close its results), checked again when focus leaves it.
  useEffect(() => {
    if (expandedId || !queued || handingOff) return;
    const searching = () => !!document.activeElement?.closest('.finder__bar');
    if (!searching()) {
      nextAnnouncement();
      return;
    }
    const onFocusOut = () => setTimeout(() => !searching() && nextAnnouncement(), 0);
    document.addEventListener('focusout', onFocusOut);
    return () => document.removeEventListener('focusout', onFocusOut);
  }, [expandedId, queued, handingOff]);

  // A job that holds the island (a timer ringing) stays expanded until its own buttons act.
  useLayoutEffect(() => {
    holdIsland(holding);
    return () => holdIsland(null);
  }, [holding]);
}
