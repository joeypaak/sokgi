import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { t } from '../i18n';
import { backend, isNative } from '../lib/backend';
import { showError } from '../lib/errors';
import { saves } from '../lib/saves';
import { useBackendEvent } from './useBackendEvent';

export type UpdateStatus = 'idle' | 'checking' | 'downloading' | 'ready';

const DAY_MS = 24 * 60 * 60 * 1000;
// All messages share one id, so each replaces the one before.
const TOAST_ID = 'sokgi-update';

/**
 * Looks for a newer Sokgi at launch and once a day (`enabled`), or when asked.
 * Nothing is downloaded before the user agrees, and restarting waits while
 * `busy`, so a recording is never cut off.
 */
export function useUpdater({ enabled, busy }: { enabled: boolean; busy: boolean }) {
  const native = isNative();
  const [version, setVersion] = useState<string | null>(null);
  const [status, setStatus] = useState<UpdateStatus>('idle');
  // Refs, so the callbacks below read the newest value without being remade.
  const statusRef = useRef(status);
  statusRef.current = status;
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const announced = useRef('');

  useEffect(() => {
    if (native) void backend.getAppInfo().then((info) => setVersion(info.version)).catch(() => {});
  }, [native]);

  const restart = useCallback(() => {
    if (busyRef.current) {
      toast.warning(t('Finish recording or transcribing first'));
      return;
    }
    void saves.idle().then(() => backend.restartToUpdate()).catch(showError);
  }, []);

  const install = useCallback(
    async (next: string) => {
      setStatus('downloading');
      const downloading = (percent: number) =>
        toast.loading(t('Downloading Sokgi {version} · {percent}%', { version: next, percent }), {
          id: TOAST_ID,
          duration: Infinity,
        });
      downloading(0);
      const stop = await backend.onUpdateProgress(({ written, total }) => {
        if (total > 0) downloading(Math.round((written / total) * 100));
      });
      try {
        await backend.installUpdate();
        setStatus('ready');
        toast.success(t('Sokgi {version} is ready', { version: next }), {
          id: TOAST_ID,
          description: t('Restart Sokgi to finish the update.'),
          duration: Infinity,
          action: { label: t('Restart'), onClick: restart },
        });
      } catch (err) {
        setStatus('idle');
        toast.error(t('The update failed'), {
          id: TOAST_ID,
          description: String(err),
          duration: 8000,
        });
      } finally {
        stop();
      }
    },
    [restart],
  );

  const checkForUpdates = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (!native) return;
      if (statusRef.current === 'ready') {
        if (!silent) restart();
        return;
      }
      if (statusRef.current !== 'idle') return;
      setStatus('checking');
      try {
        const next = await backend.checkForUpdate();
        if (!next) {
          if (!silent) toast.success(t('Sokgi is up to date'), { id: TOAST_ID });
        } else if (!silent || announced.current !== next) {
          // The daily check mentions each version only once.
          announced.current = next;
          toast(t('Sokgi {version} is available', { version: next }), {
            id: TOAST_ID,
            duration: Infinity,
            action: {
              label: t('Update'),
              onClick: (e) => {
                e.preventDefault(); // Keep the message: it shows the download next.
                void install(next);
              },
            },
            cancel: { label: t('Later'), onClick: () => {} },
          });
        }
      } catch (err) {
        // For example offline: say nothing unless the user asked.
        if (!silent) {
          toast.error(t("Couldn't check for updates"), { id: TOAST_ID, description: String(err) });
        }
      }
      setStatus('idle');
    },
    [install, native, restart],
  );

  useEffect(() => {
    if (!native || !enabled) return;
    const first = window.setTimeout(() => void checkForUpdates({ silent: true }), 5000);
    // Sokgi keeps running in the menu bar for days.
    const daily = window.setInterval(() => void checkForUpdates({ silent: true }), DAY_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(daily);
    };
  }, [checkForUpdates, enabled, native]);

  useBackendEvent(backend.onTrayCheckUpdates, () => void checkForUpdates());

  return { version, status, checkForUpdates };
}
