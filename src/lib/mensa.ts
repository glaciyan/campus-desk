import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { isMensaId, type MensaId, type MensaMenu } from '../../shared/mensa';
import { fetchMensa } from './remote';
import { storageGet, storageSet } from './storage';

type MensaLoad = { state: 'idle' } | { state: 'loading' } | { state: 'error' } | { state: 'ready'; menu: MensaMenu };

const BERLIN_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today as yyyy-mm-dd in Europe/Berlin (the menu's timezone, not the user's). */
export const berlinToday = () => BERLIN_DATE.format(new Date());

// ---------- the canteen in use ----------

const CHOICE_KEY = 'study-kanban.mensa';

function storedChoice(): MensaId {
  const stored = storageGet(CHOICE_KEY);
  return isMensaId(stored) ? stored : 'htwg';
}

// The Mensa page, the sidebar's menu and the search bar all follow this one choice.
let choice: MensaId = storedChoice();
const listeners = new Set<() => void>();

export const getMensaChoice = () => choice;

export function setMensaChoice(id: MensaId) {
  if (id === choice) return;
  choice = id;
  storageSet(CHOICE_KEY, id);
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useMensaChoice = () => useSyncExternalStore(subscribe, getMensaChoice);

// ---------- menus ----------

// One menu per canteen and page load, shared by the Mensa view, the sidebar's
// Today panel and the search bar. The worker caches each feed for 24 h, so this
// only saves round trips.
const cached: Partial<Record<MensaId, MensaMenu>> = {};
const inflight: Partial<Record<MensaId, Promise<MensaMenu>>> = {};

function load(mensa: MensaId, force: boolean): Promise<MensaMenu> {
  const hit = cached[mensa];
  if (hit && !force) return Promise.resolve(hit);
  inflight[mensa] ??= fetchMensa(mensa)
    .then((menu) => (cached[mensa] = menu))
    .finally(() => delete inflight[mensa]);
  return inflight[mensa]!;
}

const initialLoad = (mensa: MensaId): MensaLoad => {
  const menu = cached[mensa];
  return menu ? { state: 'ready', menu } : { state: 'idle' };
};

/** The menu of the chosen canteen. `enabled: false` defers the request (the search bar waits until it opens). */
export function useMensa(enabled = true) {
  const mensa = useMensaChoice();
  const [loaded, setLoaded] = useState<{ mensa: MensaId; load: MensaLoad }>(() => ({ mensa, load: initialLoad(mensa) }));
  // A result for another canteen than the chosen one counts as not loaded yet.
  const result = loaded.mensa === mensa ? loaded.load : initialLoad(mensa);

  const run = useCallback((id: MensaId, force: boolean) => {
    setLoaded((l) => (l.mensa === id && l.load.state === 'ready' && !force ? l : { mensa: id, load: { state: 'loading' } }));
    load(id, force).then(
      (menu) => setLoaded({ mensa: id, load: { state: 'ready', menu } }),
      () => setLoaded({ mensa: id, load: { state: 'error' } })
    );
  }, []);

  useEffect(() => {
    if (enabled && result.state === 'idle') run(mensa, false);
  }, [enabled, result.state, mensa, run]);

  return { result, mensa, refresh: () => run(mensa, true) };
}
