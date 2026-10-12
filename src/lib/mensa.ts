import { useCallback, useEffect, useState } from 'react';
import type { MensaMenu } from '../../shared/mensa';
import { fetchMensa } from './remote';

export type MensaLoad = { state: 'idle' } | { state: 'loading' } | { state: 'error' } | { state: 'ready'; menu: MensaMenu };

const BERLIN_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today as yyyy-mm-dd in Europe/Berlin (the menu's timezone, not the user's). */
export const berlinToday = () => BERLIN_DATE.format(new Date());

// One menu per page load, shared by the Mensa view, the sidebar's Today panel
// and the search bar. The worker caches the feed for 24 h, so this only saves
// round trips.
let cached: MensaMenu | null = null;
let inflight: Promise<MensaMenu> | null = null;

function load(force: boolean): Promise<MensaMenu> {
  if (cached && !force) return Promise.resolve(cached);
  inflight ??= fetchMensa()
    .then((menu) => (cached = menu))
    .finally(() => (inflight = null));
  return inflight;
}

/** `enabled: false` defers the request (the search bar waits until it opens). */
export function useMensa(enabled = true) {
  const [result, setResult] = useState<MensaLoad>(cached ? { state: 'ready', menu: cached } : { state: 'idle' });

  const run = useCallback((force: boolean) => {
    setResult((r) => (r.state === 'ready' && !force ? r : { state: 'loading' }));
    load(force).then(
      (menu) => setResult({ state: 'ready', menu }),
      () => setResult({ state: 'error' })
    );
  }, []);

  useEffect(() => {
    if (enabled && result.state === 'idle') run(false);
  }, [enabled, result.state, run]);

  return { result, refresh: () => run(true) };
}
