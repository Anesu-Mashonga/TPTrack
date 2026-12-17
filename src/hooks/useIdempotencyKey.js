import { useCallback, useRef } from 'react';

/** One key per form "session": double submits reuse it, so the server returns the same result. */
export function useIdempotencyKey() {
  const ref = useRef(crypto.randomUUID());
  const renew = useCallback(() => {
    ref.current = crypto.randomUUID();
  }, []);
  return [ref, renew];
}
