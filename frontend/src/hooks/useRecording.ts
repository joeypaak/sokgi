import { useRef, useState } from 'react';
import type { RecordingChange } from '../components/RecordButton';
import { pushPeaks } from '../components/LiveWaveform';
import { useDemoRecording } from '../demo/useDemoRecording';
import type { RecordingStatus, Session } from '../domain/session';
import { backend, isNative, type LiveDraft } from '../lib/backend';
import { showError } from '../lib/errors';
import { useBackendEvent } from './useBackendEvent';
import type { Sessions } from './useSessions';

type MakeSession = () => Promise<Session | null>;

interface RecordingOptions {
  /** Where the words go, or null if there is no session yet. */
  session: Session | null;
  createSession: () => Promise<Session | null>;
  showSession: (id: string) => void;
  /** Runs before a recording starts in this session. */
  prepare: (session: Session) => Promise<void>;
  sessions: Sessions;
  /** The audio of the recording is saved now. */
  onSaved: () => void;
}

/**
 * Starting, stopping, and what Go sends in between. A recording goes on while
 * another session is on the page.
 */
export function useRecording({
  session,
  createSession,
  showSession,
  prepare,
  sessions,
  onSaved,
}: RecordingOptions) {
  const native = isNative();
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [change, setChange] = useState<RecordingChange | null>(null);
  const [draft, setDraft] = useState<LiveDraft | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [level, setLevel] = useState(0);

  const demo = useDemoRecording({ sessionId, sessions, setDraft, setElapsedSec });

  const resume = (status: RecordingStatus) => {
    setSessionId(status.sessionId);
    setElapsedSec(status.elapsedSec);
  };

  const ended = () => {
    setSessionId(null);
    setDraft(null);
    setLevel(0);
  };

  const start = async (makeSession?: MakeSession) => {
    const target = makeSession ? await makeSession() : (session ?? (await createSession()));
    if (!target) return;
    try {
      if (native) {
        await prepare(target);
        resume(await backend.startRecording(target.id));
        setDraft(null);
      } else {
        demo.start(target);
        setSessionId(target.id);
      }
      showSession(target.id);
    } catch (err) {
      showError(err);
    }
  };

  const stop = async () => {
    try {
      if (native) await backend.stopRecording();
      else demo.stop();
    } catch (err) {
      showError(err);
    }
    ended();
  };

  // Every way to start or stop goes through here: the buttons, the shortcuts,
  // the search window and the menu bar. The ref knows about the first click at
  // once, so a second one before React has redrawn the button does nothing.
  const changing = useRef(false);
  const toggle = async (makeSession?: MakeSession) => {
    if (changing.current) return;
    changing.current = true;
    setChange(sessionId ? 'stopping' : 'starting');
    try {
      await (sessionId ? stop() : start(makeSession));
    } finally {
      changing.current = false;
      setChange(null);
    }
  };

  useBackendEvent(backend.onTranscriptDraft, (next) => setDraft(next.text ? next : null));

  useBackendEvent(backend.onTranscriptCommitted, (ev) => {
    sessions.addLines(ev.sessionId, ev.segments, ev.durationSec);
    // What was said after the finished sentence stays live.
    setDraft(ev.draft.text ? ev.draft : null);
  });

  useBackendEvent(backend.onRecordingLevel, (ev) => {
    pushPeaks(ev.peaks, ev.level);
    if (!ev.sessionId) return; // A sound check, not a recording.
    setLevel(ev.level);
    setElapsedSec(ev.elapsedSec);
  });

  useBackendEvent(backend.onRecordingStopped, (ev) => {
    ended();
    onSaved();
    sessions.update(ev.sessionId, (s) => ({
      audioPath: ev.audioPath ?? s.audioPath,
      audioFormat: (ev.audioFormat as Session['audioFormat']) ?? s.audioFormat,
      durationSec: Math.max(s.durationSec, ev.durationSec),
    }));
  });

  useBackendEvent(backend.onTrayToggleRecording, () => void toggle());

  return {
    /** The session that is being recorded, or null. */
    sessionId,
    change,
    draft,
    elapsedSec,
    level,
    toggle: () => void toggle(),
    /** The same, but records into this session instead of the one on the page. */
    toggleIn: (makeSession: MakeSession) => void toggle(makeSession),
    resume,
  };
}
