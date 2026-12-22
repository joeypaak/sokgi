import { useEffect, useEffectEvent } from 'react';
import { isNative, type UnlistenFn } from '../lib/backend';

/**
 * Runs `handle` whenever Go sends an event:
 *
 *   useBackendEvent(backend.onDataChanged, () => reload());
 *
 * useEffectEvent makes sure it is always the newest `handle`, with the newest
 * values in it, although we subscribe only once.
 */
export function useBackendEvent<T>(
  subscribe: (cb: (data: T) => void) => Promise<UnlistenFn>,
  handle: (data: T) => void,
) {
  const onEvent = useEffectEvent(handle);
  useEffect(() => {
    if (!isNative()) return;
    const subscribed = subscribe((data) => onEvent(data));
    return () => void subscribed.then((stop) => stop());
  }, [subscribe]);
}
