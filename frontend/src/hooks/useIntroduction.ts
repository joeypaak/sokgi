import { useEffect, useRef, useState } from 'react';
import {
  transcribes,
  type AppSettings,
  type AudioSource,
  type ModelInfo,
  type Session,
} from '../domain/session';
import { t } from '../i18n';
import { backend, isNative } from '../lib/backend';
import { showError } from '../lib/errors';
import { useBackendEvent } from './useBackendEvent';

const HEARD = 0.1; // Louder than a quiet room, softer than speech.
const NOTHING_YET = 6000; // ms after which to say what may be wrong

/** Listens without recording, to show whether sound arrives. */
export function useSoundCheck() {
  /** hearing = sound has arrived; silent = none for a while. */
  const [state, setState] = useState<'off' | 'listening' | 'silent' | 'hearing'>('off');
  // Counts the starts and stops, so that a late answer to an old start is ignored.
  const run = useRef(0);

  const stop = () => {
    run.current++;
    setState('off');
    if (isNative()) void backend.stopSoundCheck().catch(() => {});
  };

  const start = async (source: AudioSource) => {
    const mine = ++run.current;
    try {
      // The first time, this waits until the user has answered the system.
      if (isNative()) await backend.startSoundCheck(source);
      if (run.current === mine) setState('listening');
      // Went on to the next page in the meantime.
      else if (isNative()) void backend.stopSoundCheck().catch(() => {});
    } catch (err) {
      if (run.current === mine) showError(err);
    }
  };

  useEffect(() => {
    if (state !== 'listening') return;
    const timer = setTimeout(() => setState('silent'), NOTHING_YET);
    return () => clearTimeout(timer);
  }, [state]);

  // useRecording passes the same event on to the waveform.
  useBackendEvent(backend.onRecordingLevel, (ev) => {
    if (!ev.sessionId && ev.level > HEARD) setState((s) => (s === 'off' ? s : 'hearing'));
  });

  return { state, start: (source: AudioSource) => void start(source), stop };
}

export type SoundCheck = ReturnType<typeof useSoundCheck>;

/** The introduction: when it shows, and the session of the first recording. */
export function useIntroduction({
  sessions,
  settings,
  updateSettings,
  createSession,
  openSession,
}: {
  sessions: Session[];
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  createSession: (title: string) => Promise<Session | null>;
  openSession: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const session = sessions.find((s) => s.id === sessionId) ?? null;

  return {
    open,
    session,
    /** When the app starts. Those who have sessions or a model know Sokgi. */
    start: (saved: { sessions: Session[]; settings: AppSettings; models: ModelInfo[] }) => {
      const isNew =
        saved.sessions.length === 0 && !saved.models.some((m) => transcribes(m) && m.installed);
      if (isNew && !saved.settings.introduced) setOpen(true);
    },
    /** Shows it once more, and the tips too. */
    showAgain: () => {
      setSessionId(null);
      updateSettings({ seenTips: [] });
      setOpen(true);
    },
    /** The session for the first recording. Made only when it is needed. */
    recordInto: async () => {
      if (session) return session;
      const created = await createSession(t('First recording'));
      if (created) setSessionId(created.id);
      return created;
    },
    finish: () => {
      if (!settings.introduced) updateSettings({ introduced: true });
      if (session) openSession(session.id);
      setOpen(false);
    },
  };
}
