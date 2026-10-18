import { useEffect, useRef } from 'react';

/** Runs `onTimeout` `ms` after `key` turns truthy or changes; a falsy key or unmounting cancels it. */
export function useTimeout(key: unknown, ms: number, onTimeout: () => void) {
  const latest = useRef(onTimeout);
  latest.current = onTimeout;
  useEffect(() => {
    if (!key) return;
    const t = setTimeout(() => latest.current(), ms);
    return () => clearTimeout(t);
  }, [key, ms]);
}
