import { useEffect, useEffectEvent } from 'react';
import type { AppSettings, ModelInfo, RecordingStatus, Session } from '../domain/session';
import { backend, isNative } from '../lib/backend';
import { showError } from '../lib/errors';
import { useBackendEvent } from './useBackendEvent';

interface SavedData {
  sessions: Session[];
  settings: AppSettings;
  models: ModelInfo[];
}

async function read(): Promise<SavedData> {
  const [sessions, settings, models] = await Promise.all([
    backend.listSessions(),
    backend.getSettings(),
    backend.listModels(),
  ]);
  return { sessions, settings, models };
}

/**
 * Reads everything Go has saved: when the app starts, and again when another
 * process changed it. All of it arrives at once, so the window doesn't build
 * up piece by piece.
 */
export function useSavedData({
  onStart,
  onChange,
}: {
  onStart: (data: SavedData, recording: RecordingStatus) => void;
  onChange: (data: SavedData) => void;
}) {
  const start = useEffectEvent(onStart);
  useEffect(() => {
    if (!isNative()) return;
    let cancelled = false;
    Promise.all([read(), backend.getRecordingStatus()])
      .then(([data, recording]) => {
        if (!cancelled) start(data, recording);
      })
      .catch(showError);
    return () => {
      cancelled = true;
    };
  }, []);

  useBackendEvent(backend.onDataChanged, () => {
    read()
      .then(onChange)
      .catch(() => {});
  });
}
