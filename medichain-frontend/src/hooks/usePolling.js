// ─────────────────────────────────────────────────────────────
// src/hooks/usePolling.js
// Interval-based polling hook. Stops automatically on unmount.
// ─────────────────────────────────────────────────────────────

import { useEffect, useRef, useCallback } from 'react';

/**
 * Poll `fetchFn` every `intervalMs` milliseconds.
 * Stops when the component unmounts or `active` becomes false.
 *
 * @param {Function} fetchFn      Async function to call on each tick
 * @param {number}   intervalMs   Poll interval in ms
 * @param {boolean}  active       Set to false to pause polling
 * @param {boolean}  runImmediately  Call fetchFn once right away (default true)
 */
export function usePolling(fetchFn, intervalMs, active = true, runImmediately = true) {
  const timerRef   = useRef(null);
  const fetchRef   = useRef(fetchFn);
  fetchRef.current = fetchFn;        // always up to date, no re-subscription

  const tick = useCallback(async () => {
    try {
      await fetchRef.current();
    } catch {
      // Swallow polling errors — the page handles them locally
    }
  }, []);

  useEffect(() => {
    if (!active) {
      clearInterval(timerRef.current);
      return;
    }

    if (runImmediately) tick();

    timerRef.current = setInterval(tick, intervalMs);

    return () => {
      clearInterval(timerRef.current);
    };
  }, [active, intervalMs, runImmediately, tick]);
}

/**
 * Poll until a condition is met, then stop.
 *
 * @param {Function} fetchFn          Async → value
 * @param {Function} shouldStop       (value) => boolean
 * @param {Function} onResult         Called with each new value
 * @param {number}   intervalMs
 */
export function usePollUntil(fetchFn, shouldStop, onResult, intervalMs = 3000) {
  const stoppedRef = useRef(false);
  const timerRef   = useRef(null);

  useEffect(() => {
    stoppedRef.current = false;

    async function tick() {
      if (stoppedRef.current) return;
      try {
        const val = await fetchFn();
        onResult(val);
        if (shouldStop(val)) {
          stoppedRef.current = true;
          return;
        }
      } catch {}
      if (!stoppedRef.current) {
        timerRef.current = setTimeout(tick, intervalMs);
      }
    }

    timerRef.current = setTimeout(tick, 600); // small initial delay

    return () => {
      stoppedRef.current = true;
      clearTimeout(timerRef.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
