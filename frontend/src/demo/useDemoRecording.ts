import { useEffect, useEffectEvent, useRef } from 'react';
import type { Session } from '../domain/session';
import type { Sessions } from '../hooks/useSessions';
import { isNative, type LiveDraft } from '../lib/backend';
import { GENERAL_DEMO_LINES, HARRY_POTTER_DEMO_LINES } from './sessions';

/**
 * Pretends to record in the browser preview (`bun run dev`), which has no Go:
 * a new word every 260 ms.
 */
export function useDemoRecording({
  sessionId,
  sessions,
  setDraft,
  setElapsedSec,
}: {
  sessionId: string | null;
  sessions: Sessions;
  setDraft: (draft: LiveDraft) => void;
  setElapsedSec: React.Dispatch<React.SetStateAction<number>>;
}) {
  // What is being said: which line it is, and how much of it was heard so far.
  const now = useRef({ line: 0, words: 0, text: '', timestampSec: 0 });

  const finishLine = useEffectEvent((id: string) => {
    const { text, timestampSec } = now.current;
    const line = { id: `seg-${Date.now()}`, timestampSec, text };
    sessions.addLines(id, [line], timestampSec + 2);
  });

  useEffect(() => {
    if (isNative() || !sessionId) return;
    const lines = sessionId === 'harry-potter' ? HARRY_POTTER_DEMO_LINES : GENERAL_DEMO_LINES;

    const seconds = window.setInterval(() => setElapsedSec((sec) => sec + 1), 1000);
    const words = window.setInterval(() => {
      const state = now.current;
      const line = lines[state.line % lines.length].split(' ');
      if (state.words < line.length) {
        state.words += 1;
        state.text = line.slice(0, state.words).join(' ');
      } else {
        finishLine(sessionId);
        now.current = { line: state.line + 1, words: 0, text: '', timestampSec: state.timestampSec + 3 };
      }
      const { text, timestampSec } = now.current;
      setDraft({ sessionId, timestampSec, text, speaker: null });
    }, 260);

    return () => {
      window.clearInterval(seconds);
      window.clearInterval(words);
    };
  }, [sessionId, setDraft, setElapsedSec]);

  return {
    start: (session: Session) => {
      const last = session.segments[session.segments.length - 1];
      const timestampSec = last ? last.timestampSec + 2 : 0;
      now.current = { line: 0, words: 0, text: '', timestampSec };
      setElapsedSec(session.durationSec);
      setDraft({ sessionId: session.id, timestampSec, text: '', speaker: null });
    },
    stop: () => {
      const { text, timestampSec } = now.current;
      if (sessionId && text) {
        sessions.addLines(
          sessionId,
          [{ id: `seg-${Date.now()}`, timestampSec, text }],
          timestampSec + 2,
        );
      }
      now.current.text = '';
    },
  };
}
