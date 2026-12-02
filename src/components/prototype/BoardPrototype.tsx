// PROTOTYPE — throwaway. Question: how could the sky_hours design system
// (claude.ai/artifact/8UnXxPNxtbJ6UWMSbsBV6U) look on the kanban board?
// Three variants of the existing kanban view, switchable via `?variant=`
// (off | A | B | C), with a floating bar at the bottom (← / → keys too).
// Only the board's rendering changes; data, drag and drop and mutations are
// the real ones. Nothing here ships to production (see `enabled`).
// Fold the winner into index.css / Board properly, then delete this folder.
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';

import './switcher.css';

const SkyFrame = lazy(() => import('./SkyFrame'));

export const VARIANTS = [
  { key: 'off', name: 'Current board' },
  { key: 'A', name: 'Sky ground' },
  { key: 'B', name: 'A sky per column' },
  { key: 'C', name: 'Specimen sheet' },
] as const;
export type VariantKey = (typeof VARIANTS)[number]['key'];

// Dev server and branch previews only, never the production Worker.
const enabled =
  import.meta.env.DEV ||
  (typeof location !== 'undefined' && location.hostname !== 'study-kanban.glcywork.workers.dev');

function readVariant(): VariantKey {
  const v = new URLSearchParams(location.search).get('variant');
  return VARIANTS.some((x) => x.key === v) ? (v as VariantKey) : 'off';
}

function writeVariant(v: VariantKey) {
  const url = new URL(location.href);
  if (v === 'off') url.searchParams.delete('variant');
  else url.searchParams.set('variant', v);
  history.replaceState(history.state, '', url);
}

export default function BoardPrototype({ children }: { children: ReactNode }) {
  const [variant, setVariant] = useState<VariantKey>(() => (enabled ? readVariant() : 'off'));

  const step = (dir: 1 | -1) =>
    setVariant((cur) => {
      const i = VARIANTS.findIndex((x) => x.key === cur);
      const next = VARIANTS[(i + dir + VARIANTS.length) % VARIANTS.length].key;
      writeVariant(next);
      return next;
    });

  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.closest('input, textarea, [contenteditable], [role="dialog"]') || el.isContentEditable)) return;
      step(e.key === 'ArrowRight' ? 1 : -1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!enabled) return <>{children}</>;

  const current = VARIANTS.find((x) => x.key === variant)!;
  return (
    <>
      {variant === 'off' ? (
        children
      ) : (
        <Suspense fallback={children}>
          <SkyFrame variant={variant}>{children}</SkyFrame>
        </Suspense>
      )}
      <div className="proto-switcher" role="toolbar" aria-label="Prototype variants">
        <button type="button" onClick={() => step(-1)} aria-label="Previous variant">
          ←
        </button>
        <span>
          {current.key} <em>({current.name})</em>
        </span>
        <button type="button" onClick={() => step(1)} aria-label="Next variant">
          →
        </button>
      </div>
    </>
  );
}
