import { useEffect, useRef, useState } from 'react';
import type { AudioSource } from '../domain/session';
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
  // Starting can take long: the first time, it waits until the user has answered
  // the system. So each call to Go waits for the one before. Otherwise a stop
  // could overtake its start, and the microphone would stay on.
  const last = useRef<Promise<void>>(Promise.resolve());
  const inOrder = (call: () => Promise<void>) => {
    const result = last.current.then(() => (isNative() ? call() : undefined));
    last.current = result.catch(() => {});
    return result;
  };

  const stop = () => {
    run.current++;
    setState('off');
    void inOrder(backend.stopSoundCheck).catch(() => {});
  };

  const start = async (source: AudioSource) => {
    const mine = ++run.current;
    try {
      await inOrder(() => backend.startSoundCheck(source));
      if (run.current === mine) setState('listening');
    } catch (err) {
      if (run.current === mine) showError(err);
    }
  };

  // Not past the page that it is on. It only uses refs, so the first one will do.
  useEffect(() => stop, []);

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
