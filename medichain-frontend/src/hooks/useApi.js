// ─────────────────────────────────────────────────────────────
// src/hooks/useApi.js
// Generic data-fetching hook.
// Handles loading / error / refetch with optional auto-fetch on mount.
// ─────────────────────────────────────────────────────────────

import { useState, useEffect, useCallback, useRef } from 'react';
import { parseError } from '../utils/errorHandler.js';

/**
 * @param {Function} fetchFn     Async function that returns data
 * @param {any[]}    deps        useEffect dependency array
 * @param {Object}   options
 * @param {boolean}  options.immediate   Fetch on mount (default true)
 * @param {any}      options.initialData Initial value for `data`
 */
export function useApi(fetchFn, deps = [], options = {}) {
  const { immediate = true, initialData = null } = options;

  const [data,    setData]    = useState(initialData);
  const [loading, setLoading] = useState(immediate);
  const [error,   setError]   = useState(null);
  const mountedRef = useRef(true);

  const execute = useCallback(async (...args) => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchFn(...args);
      if (mountedRef.current) setData(result);
      return result;
    } catch (err) {
      const parsed = parseError(err);
      if (mountedRef.current) setError(parsed);
      throw err;
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    mountedRef.current = true;
    if (immediate) execute();
    return () => { mountedRef.current = false; };
  }, [execute, immediate]);

  return { data, loading, error, refetch: execute, setData };
}

/**
 * Variant: runs the fetch function manually (not on mount).
 * Returns [execute, { data, loading, error }].
 */
export function useLazyApi(fetchFn) {
  const [state, setState] = useState({ data: null, loading: false, error: null });
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const execute = useCallback(async (...args) => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const result = await fetchFn(...args);
      if (mountedRef.current) setState({ data: result, loading: false, error: null });
      return result;
    } catch (err) {
      const parsed = parseError(err);
      if (mountedRef.current) setState((s) => ({ ...s, loading: false, error: parsed }));
      throw err;
    }
  }, [fetchFn]);

  return [execute, state];
}
