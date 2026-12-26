import { useRef, useState } from 'react';
import type { AppSettings } from '../domain/session';
import { backend, isNative } from '../lib/backend';
import { showError } from '../lib/errors';
import { saves } from '../lib/saves';

/** Until the saved ones are read. The real defaults are in Go (internal/store). */
const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  uiLanguage: 'system',
  showTimestamps: true,
  autoScroll: true,
  design: 'soft',
  layout: 'standard',
  animations: 'vivid',
  fontSize: 15.5,
  defaultModel: 'cohere-transcribe-2-nano',
  defaultLanguage: 'Auto-detect',
  defaultTranscriptMode: 'clean',
  defaultAudioSource: 'mic',
  audioFormat: 'm4a',
  globalShortcut: null,
  autoCheckUpdates: true,
  defaultConversation: false,
  device: '',
  downloadLocation: '',
  onboarded: true,
  seenTips: [],
};

/** The settings, and the ways to change them. */
export function useSettings() {
  const native = isNative();
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  /** False while the app is starting. */
  const [loaded, setLoaded] = useState(!native);

  // The same settings once more. Go gets all of them at every change, and state
  // may be from before: while a folder is being picked, for example.
  const newest = useRef(settings);
  const show = (next: AppSettings) => {
    newest.current = next;
    setSettings(next);
  };

  const load = (saved: AppSettings) => {
    show(saved);
    setLoaded(true);
  };

  const update = (patch: Partial<AppSettings>) => {
    const next = { ...newest.current, ...patch };
    show(next);
    if (native) saves.latest('settings', () => backend.updateSettings(next), showError);
  };

  const setGlobalShortcut = (shortcut: string | null) => {
    update({ globalShortcut: shortcut });
    if (native) void saves.run(() => backend.setGlobalShortcut(shortcut)).catch(showError);
  };

  const pickDownloadFolder = () => {
    if (!native) return;
    backend
      .pickDownloadFolder()
      .then((folder) => {
        if (folder) update({ downloadLocation: folder });
      })
      .catch(showError);
  };

  return { settings, loaded, load, update, setGlobalShortcut, pickDownloadFolder };
}
