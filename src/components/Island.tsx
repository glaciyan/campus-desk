import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import {
  bringToFront,
  endJob,
  expandJob,
  foldIsland,
  holdIsland,
  kindOf,
  nextAnnouncement,
  setJobState,
  useExpandedJob,
  useFoldAt,
  useJobs,
  useQueuedAnnouncements,
  type JobHandle,
} from '../jobs';
import { t } from '../i18n';
import { useJobChimes } from '../jobs/chimes';
import { arrange, entriesOf, MAX_SQUARES, pick, ranked, type Entry } from '../jobs/entries';
import { useTimeout } from '../lib/useTimeout';
import { useOutsideClick } from '../lib/useOutsideClick';

/**
 * The search bar's dynamic island: a black shell behind the bar. While a
 * background job (src/jobs) runs it grows out of both ends, like the
 * iPhone's island around the cameras: the job's glyph on the left, its text
 * on the right. Pressing either lobe swells it a little; a click drops it down
 * from behind the bar into the expanded island, whose content the job's kind
 * renders (JobKind.Expanded). A click outside, into the search, or Esc folds it back.
 * Jobs enter folded (timers), expanded (undo, task created: urgent, stays),
 * or as an announcement (offline: expanded for a few seconds, then folded to
 * wherever its priority puts it; it waits while something else is expanded or
 * the search has focus). See `Show` in src/jobs/store.ts.
 *
 * One job is in front: the expanded one, else a finished one, else the one
 * with the highest priority, newest first. Every other job floats beside the
 * bar as a small square with its glyph; clicking one brings it to the front,
 * expanded. A finished job chimes; folded it ends after a moment, expanded it
 * stays until the island folds.
 */

/** How often running timers redraw. */
const TICK_MS = 250;
/** How long a finished job stays folded before the island lets it go. */
const LINGER_MS = 2600;
/** After the pointer leaves, a notice that already expired still stays this long. */
const GRACE_MS = 1500;
/** How long the fold back from expanded runs on the no-overshoot curve (matches the CSS). */
const FOLD_MS = 600;
/** When the front job ends and another takes over: how long the old one shrinks behind the bar first. */
const HANDOFF_MS = 480;
/** Then the next job's square merges into the growing island (matches the CSS animation). */
const MERGE_MS = 320;
/** A square whose job ended shrinks away in its slot (matches the CSS animation). */
const GONE_MS = 320;
/** Swapping the expanded content: the old one out, the new one in (matches the CSS animations). */
const SWAP_MS = 420;
/** How long the lobes take to fade out as the island expands (matches the CSS). */
const LOBES_MS = 300;

const handleFor = (id: string): JobHandle<unknown> => ({
  update: (state) => setJobState(id, state),
  end: () => endJob(id),
  fold: () => expandJob(null),
});

/** The expanded panel's least height (the design's: 56px buttons with room around them). */
const PANEL_MIN = 70;

export default function Island() {
  const jobs = useJobs();
  const expandedId = useExpandedJob();
  const foldAt = useFoldAt();
  const queued = useQueuedAnnouncements();
  const [, setTick] = useState(0);
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const leftAt = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const entries = entriesOf(jobs, Date.now());
  const primary = pick(entries, expandedId);
  const expanded = !!primary && primary.job.id === expandedId;
  const ticking = entries.some((e) => e.view.ticking);

  // Shrinking back out of the expanded island runs without the spring. Set in the same render
  // as the state change: a transition keeps the curve it started with.
  const [folding, setFolding] = useState(false);
  const [prevExpanded, setPrevExpanded] = useState(expanded);
  if (prevExpanded !== expanded) {
    setPrevExpanded(expanded);
    setFolding(!expanded);
  }
  useTimeout(folding, FOLD_MS, () => setFolding(false));

  useEffect(() => {
    if (!ticking) return;
    const id = setInterval(() => setTick((t) => t + 1), TICK_MS);
    return () => clearInterval(id);
  }, [ticking]);

  // The island keeps its last content while it folds away.
  const last = useRef<Entry | null>(null);
  useLayoutEffect(() => {
    if (primary) last.current = primary;
  });

  // Handoff: when the job in front ends, folds behind a job that outranks it, or a square comes
  // to the front while folded (a timer finishing behind another), the island first shrinks back
  // behind the bar with the old content, and only then grows out with the next job (which stays
  // a square meanwhile; the old one becomes a square only then). Set during render so no frame
  // shows the swap. `wasExpanded` keeps the squares where they were meanwhile.
  // Swap: when another job takes over the expanded island (a square opened over it, an urgent
  // notice), the island stays open and only the content changes: the old one lifts away as the
  // new one comes in, and the shell follows the new height.
  const [handoff, setHandoff] = useState<{ entry: Entry; wasExpanded: boolean } | null>(null);
  const [swap, setSwap] = useState<Entry | null>(null);
  const [lobesOf, setLobesOf] = useState<string | null>(null);
  // The job that comes to the front from a square: the square merges into the island from the
  // slot it was in (the row keeps its order, see `arrange`).
  const [merging, setMerging] = useState<string | null>(null);
  const shownSquares = useRef<Entry[]>([]);
  const mergeFrom = (id: string | null) => (id && shownSquares.current.some((e) => e.job.id === id) ? id : null);
  const primaryId = primary?.job.id ?? null;
  const [prevPrimaryId, setPrevPrimaryId] = useState(primaryId);
  if (primaryId !== prevPrimaryId) {
    setPrevPrimaryId(primaryId);
    const ended = !!prevPrimaryId && !jobs.some((j) => j.id === prevPrimaryId);
    const before = last.current?.job.id === prevPrimaryId ? last.current : null;
    const fromSquare = !prevExpanded && !expanded && !!mergeFrom(primaryId);
    if (before && primaryId && (ended || (prevExpanded && !expanded) || fromSquare)) {
      setHandoff({ entry: before, wasExpanded: prevExpanded });
      // Closed, it shrinks on the base transitions; the next job then grows on the spring.
      setFolding(false);
    } else if (expanded) {
      if (before && prevExpanded) setSwap(before);
      // Folded, the lobes showed another job: they fade out with its glyph and text.
      if (before && !prevExpanded) setLobesOf(before.job.id);
      setMerging(mergeFrom(primaryId));
    }
  }
  useTimeout(lobesOf, LOBES_MS, () => setLobesOf(null));
  useTimeout(swap, SWAP_MS, () => setSwap(null));
  const leaving = expanded ? swap : null;
  useEffect(() => {
    if (!handoff) return;
    const t = setTimeout(() => {
      setHandoff(null);
      setMerging(mergeFrom(primaryId));
    }, HANDOFF_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handoff]);
  useTimeout(merging, MERGE_MS, () => setMerging(null));

  const shown = handoff?.entry ?? primary ?? last.current;

  // The shell grows to whatever the kind's expanded content needs.
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelHeight, setPanelHeight] = useState(PANEL_MIN);
  const shownId = shown?.job.id;
  useLayoutEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    const measure = () => setPanelHeight(Math.max(PANEL_MIN, el.offsetHeight));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [shownId]);

  useJobChimes(entries);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    if (expandedId || !queued || handoff) return;
    const searching = () => !!document.activeElement?.closest('.finder__bar');
    if (!searching()) {
      nextAnnouncement();
      return;
    }
    const onFocusOut = () => setTimeout(() => !searching() && nextAnnouncement(), 0);
    document.addEventListener('focusout', onFocusOut);
    return () => document.removeEventListener('focusout', onFocusOut);
  }, [expandedId, queued, handoff]);

  // A job that holds the island (a timer ringing) stays expanded until its own buttons act.
  const holding = expanded && primary?.view.holds ? primary.job.id : null;
  useLayoutEffect(() => {
    holdIsland(holding);
    return () => holdIsland(null);
  }, [holding]);

  // The expanded island floats over dialogs, so it is the topmost layer: Esc and a click on a
  // dialog's backdrop only fold it, and the next one reaches the dialog. (Esc listens in the
  // capture phase, ahead of the dialog's own; a ringing timer holds the island and lets them pass.)
  useOutsideClick(
    [rootRef],
    (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (foldIsland() && target?.matches('.modal__backdrop')) e.stopPropagation();
    },
    expanded,
  );
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && foldIsland()) e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [expanded]);

  const open = !!primary && !handoff;
  const press = {
    onPointerDown: () => setPressed(true),
    onPointerUp: () => setPressed(false),
    onPointerLeave: () => setPressed(false),
    onPointerCancel: () => setPressed(false),
    onClick: () => {
      setPressed(false);
      if (primary) expandJob(primary.job.id);
    },
  };
  // During a handoff the next job is still a square and the leaving one is not one yet (it is in
  // the closing shell); right after, the next one's square merges away from the slot it was in
  // and the leaving one's square takes that slot.
  const mergingSquare = merging && primary?.job.id === merging ? primary : null;
  const rest = ranked(entries).filter((e) => (handoff ? e.job.id !== handoff.entry.job.id : e !== primary));
  // A square whose job ends (sync back, a timer stopped elsewhere) stays a moment to leave.
  const [gone, setGone] = useState<Entry[]>([]);
  const [prevJobs, setPrevJobs] = useState(jobs);
  if (jobs !== prevJobs) {
    setPrevJobs(jobs);
    const ended = shownSquares.current.filter(
      (e) => !jobs.some((j) => j.id === e.job.id) && !gone.some((g) => g.job.id === e.job.id),
    );
    if (ended.length) setGone([...gone, ...ended]);
  }
  useTimeout(gone.length > 0 && gone, GONE_MS, () => setGone([]));
  const squares = arrange(rest, shownSquares.current.map((e) => e.job.id), mergingSquare, gone).slice(
    0,
    MAX_SQUARES + (mergingSquare ? 1 : 0) + gone.length,
  );
  useLayoutEffect(() => {
    shownSquares.current = squares;
  });
  // Closed (nothing runs, or a handoff) shrinks on the base transitions, which never overshoot.
  const state = !open
    ? ''
    : expanded
      ? ' island--open island--expanded'
      : `${pressed ? ' island--open island--pressed' : ' island--open'}${folding ? ' island--folding' : ''}`;
  const view = shown?.view;
  const lobes = (expanded && lobesOf && entries.find((e) => e.job.id === lobesOf)?.view) || view;

  return (
    <div
      ref={rootRef}
      className={`island${state}${handoff?.wasExpanded ? ' island--handoff-expanded' : ''}`}
      style={{ '--job-color': view?.color, '--island-panel-h': `${panelHeight}px` } as CSSProperties}
      inert={!open}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => {
        setHovered(false);
        leftAt.current = Date.now();
      }}
    >
      <div className="island__shell" />
      {view && lobes && shown && (
        <>
          <button
            type="button"
            className="island__lobe island__lobe--glyph"
            style={{ '--job-color': lobes.color } as CSSProperties}
            aria-label={t('island.open', { label: lobes.label })}
            aria-expanded={expanded}
            inert={expanded}
            {...press}
          >
            {lobes.glyph}
          </button>
          <button
            type="button"
            className="island__lobe island__lobe--text"
            style={{ color: lobes.textColor }}
            aria-label={t('island.open', { label: lobes.label })}
            aria-expanded={expanded}
            inert={expanded}
            {...press}
          >
            {lobes.text}
          </button>
          {leaving && (
            <div
              className="island__panel island__panel--out"
              style={{ '--job-color': leaving.view.color } as CSSProperties}
              aria-hidden
              inert
            >
              <leaving.kind.Expanded key={leaving.job.id} state={leaving.job.state} now={Date.now()} job={handleFor(leaving.job.id)} />
            </div>
          )}
          <div
            ref={panelRef}
            className={`island__panel${leaving ? ' island__panel--in' : ''}`}
            role="group"
            aria-label={view.label}
            inert={!expanded}
          >
            <shown.kind.Expanded key={shown.job.id} state={shown.job.state} now={Date.now()} job={handleFor(shown.job.id)} />
          </div>
        </>
      )}
      {squares.length > 0 && (
        <div className="island__squares">
          {squares.map((e, i) => {
            const ended = gone.includes(e);
            return (
              <button
                key={e.job.id}
                type="button"
                className={`island__square${e === mergingSquare ? ' island__square--merging' : ''}${ended ? ' island__square--gone' : ''}`}
                style={{ '--job-color': e.view.color, '--square-at': i } as CSSProperties}
                aria-label={t('island.show', { label: e.view.label })}
                title={e.view.label}
                inert={e === mergingSquare || ended || !!holding}
                onClick={() => bringToFront(e.job.id, primary?.job.id)}
              >
                {e.view.glyph}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
