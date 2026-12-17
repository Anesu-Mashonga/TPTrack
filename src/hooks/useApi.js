import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribe } from '@/api';

export const UNAUTHORIZED_EVENT = 'tptrack:unauthorized';

function signalIfUnauthorized(err) {
  if (err?.code === 'UNAUTHENTICATED') window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
}

/**
 * Fetch data from the API and keep it fresh: refetches when `deps` change and silently
 * whenever any record changes (after a mutation anywhere in the app or in another tab).
 */
export function useApi(fetcher, deps = [], { enabled = true } = {}) {
  const [state, setState] = useState({ data: undefined, error: null, loading: enabled });
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const requestId = useRef(0);

  const load = useCallback(async (silent = false) => {
    const id = ++requestId.current;
    if (!silent) setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetcherRef.current();
      if (id === requestId.current) setState({ data, error: null, loading: false });
    } catch (error) {
      signalIfUnauthorized(error);
      if (id === requestId.current) setState((s) => ({ ...s, error, loading: false }));
    }
  }, []);

  useEffect(() => {
    if (enabled) load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled, load]);

  useEffect(() => {
    if (!enabled) return undefined;
    let timer;
    const off = subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(() => load(true), 30);
    });
    return () => {
      clearTimeout(timer);
      off();
    };
  }, [enabled, load]);

  return { ...state, reload: () => load(false) };
}

/** Wrap a mutation: tracks pending state so buttons can disable during submit. */
export function useMutation(fn) {
  const [pending, setPending] = useState(false);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const inFlight = useRef(false);

  const run = useCallback(async (...args) => {
    if (inFlight.current) return undefined; // ignore double clicks
    inFlight.current = true;
    setPending(true);
    try {
      return await fnRef.current(...args);
    } catch (err) {
      signalIfUnauthorized(err);
      throw err;
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }, []);

  return [run, pending];
}
