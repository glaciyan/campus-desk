import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { endJob, expandJob, kindOf, setJobState, useExpandedJob, useJobs, type Job, type JobHandle, type JobKind, type JobView } from '../jobs';

/**
 * The search bar's dynamic island: a black shell behind the bar. While a
 * background job (src/jobs) runs it grows out of both ends, like the
 * iPhone's island around the cameras: the job's glyph on the left, its text
 * on the right. Pressing either lobe swells it a little; a click drops it down
 * from behind the bar into the expanded island, whose content the job's kind
 * renders (JobKind.Expanded). A click outside, into the search, or Esc folds it back.
 * Any action can pop it open (`notify`, or startJob with `expand`).
 *
 * One job shows: the expanded one, else a finished one, else the newest. A
 * finished job chimes; folded it ends after a moment, expanded it stays
 * until the island folds.
 */

interface Entry {
  job: Job;
  kind: JobKind<unknown>;
  view: JobView;
}

/** How long a finished job stays folded before the island lets it go. */
const LINGER_MS = 2600;
/** After the pointer leaves, a notice that already expired still stays this long. */
const GRACE_MS = 1500;
/** How long the fold back from expanded runs on the no-overshoot curve (matches the CSS). */
const FOLD_MS = 600;

function entriesOf(jobs: readonly Job[], now: number): Entry[] {
  return jobs.flatMap((job) => {
    const kind = kindOf(job);
    return kind ? [{ job, kind, view: kind.view(job.state, now) }] : [];
  });
}

function pick(entries: Entry[], expandedId: string | null): Entry | null {
  return (
    entries.find((e) => e.job.id === expandedId) ??
    entries.find((e) => e.view.finished) ??
    entries[entries.length - 1] ??
    null
  );
}

const handleFor = (id: string): JobHandle<unknown> => ({
  update: (state) => setJobState(id, state),
  end: () => endJob(id),
  fold: () => expandJob(null),
});

/** The expanded panel's least height (the design's: 56px buttons with room around them). */
const PANEL_MIN = 70;

/** Three soft rising notes, three times (no audio file, so nothing for the CSP to allow). */
function chime() {
  try {
    const ctx = new AudioContext();
    const t = ctx.currentTime;
    for (let round = 0; round < 3; round++) {
      [880, 1174.7, 1568].forEach((freq, i) => {
        const at = t + round * 0.9 + i * 0.16;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.16, at + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.7);
        osc.connect(gain).connect(ctx.destination);
        osc.start(at);
        osc.stop(at + 0.75);
      });
    }
    setTimeout(() => void ctx.close(), 3500);
  } catch {
    // No audio (blocked autoplay or no device): "Done" still shows.
  }
}

export default function Island() {
  const jobs = useJobs();
  const expandedId = useExpandedJob();
  const [, setTick] = useState(0);
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const leftAt = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);
  // The shell grows to whatever the kind's expanded content needs.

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
  useEffect(() => {
    if (!folding) return;
    const t = setTimeout(() => setFolding(false), FOLD_MS);
    return () => clearTimeout(t);
  }, [folding]);

  useEffect(() => {
    if (!ticking) return;
    const id = setInterval(() => setTick((t) => t + 1), 250);
    return () => clearInterval(id);
  }, [ticking]);

  // The island keeps its last content while it folds away.
  const last = useRef<Entry | null>(null);
  useLayoutEffect(() => {
    if (primary) last.current = primary;
  });
  const shown = primary ?? last.current;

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

  // Chime once per finish (a restarted timer chimes again).
  const chimed = useRef(new Set<string>());
  for (const e of entries) if (!e.view.finished) chimed.current.delete(e.job.id);
  const finishedId = primary?.view.finished ? primary.job.id : null;
  useEffect(() => {
    if (!finishedId || chimed.current.has(finishedId)) return;
    chimed.current.add(finishedId);
    chime();
  }, [finishedId]);

  // Folded, a finished job goes after a moment; expanded, it waits for the fold.
  useEffect(() => {
    if (!finishedId || expanded) return;
    const t = setTimeout(() => endJob(finishedId), LINGER_MS);
    return () => clearTimeout(t);
  }, [finishedId, expanded]);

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

  // Jobs that expire (notices) end on time, but never under the pointer.
  const expiries = entries.flatMap((e) => (e.view.expiresAt ? [[e.job.id, e.view.expiresAt] as const] : []));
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

  useEffect(() => {
    if (!expanded) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) expandJob(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') expandJob(null);
    };
    // Capture phase: modals stop mousedown propagation.
    document.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [expanded]);

  const open = !!primary;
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
  const state = expanded
    ? ' island--open island--expanded'
    : `${!open ? '' : pressed ? ' island--open island--pressed' : ' island--open'}${folding ? ' island--folding' : ''}`;
  const view = shown?.view;

  return (
    <div
      ref={rootRef}
      className={`island${state}`}
      style={{ '--job-color': view?.color, '--island-panel-h': `${panelHeight}px` } as CSSProperties}
      inert={!open}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => {
        setHovered(false);
        leftAt.current = Date.now();
      }}
    >
      <div className="island__shell" />
      {view && shown && (
        <>
          <button
            type="button"
            className="island__lobe island__lobe--glyph"
            aria-label={`Open: ${view.label}`}
            aria-expanded={expanded}
            inert={expanded}
            {...press}
          >
            {view.glyph}
          </button>
          <button
            type="button"
            className="island__lobe island__lobe--text"
            style={{ color: view.textColor }}
            aria-label={`Open: ${view.label}`}
            aria-expanded={expanded}
            inert={expanded}
            {...press}
          >
            {view.text}
          </button>
          <div ref={panelRef} className="island__panel" role="group" aria-label={view.label} inert={!expanded}>
            <shown.kind.Expanded state={shown.job.state} now={Date.now()} job={handleFor(shown.job.id)} />
          </div>
        </>
      )}
    </div>
  );
}
