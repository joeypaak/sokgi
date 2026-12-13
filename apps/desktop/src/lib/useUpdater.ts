import { useCallback, useEffect, useRef, useState } from 'react';
import { getVersion } from '@tauri-apps/api/app';
import { relaunch } from '@tauri-apps/plugin-process';
import { check, type Update } from '@tauri-apps/plugin-updater';
import { toast } from 'sonner';

export type UpdateStatus = 'idle' | 'checking' | 'downloading' | 'ready';

const DAY_MS = 24 * 60 * 60 * 1000;
const TOAST_ID = 'sokgi-update';

/**
 * Checks GitHub Releases for a signed update, installs it on request, and
 * defers the restart while `busy` so a recording or transcription is never cut off.
 */
export function useUpdater({
  native,
  enabled,
  busy,
}: {
  native: boolean;
  enabled: boolean;
  busy: boolean;
}) {
  const [version, setVersion] = useState<string | null>(null);
  const [status, setStatus] = useState<UpdateStatus>('idle');
  const statusRef = useRef(status);
  statusRef.current = status;
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const announced = useRef<string | null>(null);

  useEffect(() => {
    if (native) void getVersion().then(setVersion).catch(() => {});
  }, [native]);

  const restart = useCallback(() => {
    if (busyRef.current) {
      toast.warning('Finish recording or transcribing first', {
        description: 'The update installs when Sokgi restarts.',
      });
      return;
    }
    void relaunch().catch((err) => toast.error(`Restart failed: ${err}`));
  }, []);

  const offerRestart = useCallback(
    (next: string) =>
      toast.success(`Sokgi ${next} is installed`, {
        id: TOAST_ID,
        description: 'Restart now, or it will take effect the next time Sokgi opens.',
        duration: Infinity,
        action: { label: 'Restart', onClick: restart },
      }),
    [restart],
  );

  const install = useCallback(
    async (update: Update) => {
      setStatus('downloading');
      let total = 0;
      let received = 0;
      toast.loading(`Downloading Sokgi ${update.version}…`, { id: TOAST_ID, duration: Infinity });
      try {
        await update.downloadAndInstall((event) => {
          if (event.event === 'Started') total = event.data.contentLength ?? 0;
          if (event.event === 'Progress' && total > 0) {
            received += event.data.chunkLength;
            toast.loading(
              `Downloading Sokgi ${update.version} · ${Math.round((received / total) * 100)}%`,
              { id: TOAST_ID, duration: Infinity },
            );
          }
        });
        setStatus('ready');
        offerRestart(update.version);
      } catch (err) {
        setStatus('idle');
        toast.error(`Update failed: ${err}`, { id: TOAST_ID, duration: 8000 });
      }
    },
    [offerRestart],
  );

  const checkForUpdates = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (!native) {
        if (!silent) toast('Updates are available in the desktop app only.');
        return;
      }
      if (statusRef.current === 'ready') {
        if (!silent) restart();
        return;
      }
      if (statusRef.current !== 'idle') return;
      setStatus('checking');
      try {
        const update = await check();
        setStatus('idle');
        if (!update) {
          if (!silent) toast.success("You're on the latest version of Sokgi.");
          return;
        }
        // Background checks announce each version once instead of every day.
        if (silent && announced.current === update.version) {
          void update.close();
          return;
        }
        announced.current = update.version;
        toast(`Sokgi ${update.version} is available`, {
          id: TOAST_ID,
          description: `You have ${update.currentVersion}.`,
          duration: Infinity,
          action: { label: 'Update', onClick: () => void install(update) },
          cancel: { label: 'Later', onClick: () => void update.close() },
        });
      } catch (err) {
        setStatus('idle');
        // Offline or no release yet: stay quiet unless the user asked.
        if (!silent) toast.error(`Could not check for updates: ${err}`);
      }
    },
    [install, native, restart],
  );

  useEffect(() => {
    if (!native || !enabled) return;
    const first = window.setTimeout(() => void checkForUpdates({ silent: true }), 5000);
    // Sokgi keeps running in the menu bar, so re-check daily.
    const daily = window.setInterval(() => void checkForUpdates({ silent: true }), DAY_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(daily);
    };
  }, [checkForUpdates, enabled, native]);

  return { version, status, checkForUpdates };
}
