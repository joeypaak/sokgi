import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * A panel that floats out while the pointer is on its button or on the panel
 * itself. It waits a moment before it closes, so the pointer can cross the gap
 * between the two.
 */
export function usePeek(allowed: boolean) {
  const [peeking, setPeeking] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const close = useCallback(() => {
    window.clearTimeout(timer.current);
    setPeeking(false);
  }, []);

  const enter = useCallback(() => {
    window.clearTimeout(timer.current);
    if (allowed) setPeeking(true);
  }, [allowed]);

  const leave = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPeeking(false), 180);
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return { peeking, enter, leave, close };
}
