import { useCallback, useEffect, useState } from 'react';
import { backend } from './backend';

export type UpdateStatus = 'idle' | 'checking' | 'downloading' | 'ready';

/**
 * Sokgi 2's updater is not built yet (stage 5). For now this reports the
 * app version and lets the rest of the UI keep its shape.
 */
export function useUpdater({ native }: { native: boolean; enabled: boolean; busy: boolean }) {
  const [version, setVersion] = useState<string | null>(null);
  const [status] = useState<UpdateStatus>('idle');

  useEffect(() => {
    if (native) void backend.getAppInfo().then((info) => setVersion(info.version)).catch(() => {});
  }, [native]);

  const checkForUpdates = useCallback(async (_opts?: { manual?: boolean }) => {}, []);

  return { version, status, checkForUpdates };
}
