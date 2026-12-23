import { useEffect, useEffectEvent, useState } from 'react';
import { toast } from 'sonner';
import type { Session } from '../domain/session';
import type { Word } from '../domain/words';
import { t } from '../i18n';
import { backend, isNative } from '../lib/backend';
import { showError } from '../lib/errors';
import { useBackendEvent } from './useBackendEvent';
import type { Sessions } from './useSessions';

const NO_WORDS: Word[] = [];

/** The user's words that count for the session on the page. */
export function useWords(session: Session | null, sessions: Sessions) {
  const native = isNative();
  const sessionId = session?.id ?? null;
  // Remembers whose words these are, so that another session never shows them.
  const [loaded, setLoaded] = useState<{ sessionId: string; list: Word[] } | null>(null);
  const list = loaded && loaded.sessionId === sessionId ? loaded.list : NO_WORDS;

  const change = (to: (list: Word[]) => Word[]) => {
    if (sessionId) setLoaded({ sessionId, list: to(list) });
  };

  const load = useEffectEvent((id: string, isCurrent: () => boolean) => {
    if (!native) return;
    backend
      .listWords(id)
      .then((words) => {
        if (isCurrent()) setLoaded({ sessionId: id, list: words });
      })
      .catch(showError);
  });
  useEffect(() => {
    let current = true;
    if (sessionId) load(sessionId, () => current);
    return () => {
      current = false;
    };
  }, [sessionId]);
  useBackendEvent(backend.onDataChanged, () => {
    if (sessionId) load(sessionId, () => true);
  });

  /** Adds a word, or changes the one with the same id. */
  const save = async (word: Word): Promise<Word | null> => {
    try {
      const saved = native ? await backend.saveWord(word) : { ...word, id: word.id || `word-${Date.now()}` };
      change((all) =>
        all.some((w) => w.id === saved.id) ? all.map((w) => (w.id === saved.id ? saved : w)) : [...all, saved],
      );
      return saved;
    } catch (err) {
      showError(err);
      return null;
    }
  };

  const remove = (id: string) => {
    change((all) => all.filter((w) => w.id !== id));
    if (native) void backend.deleteWord(id).catch(showError);
  };

  /** Replaces the wrong spellings in the text that is already there. */
  const correct = async () => {
    if (!session || !native) return;
    try {
      const corrected = await backend.correctSession(session.id);
      const before = session.segments.filter((seg) => seg.id in corrected);
      if (before.length === 0) {
        toast(t('Nothing to correct'));
        return;
      }
      sessions.update(session.id, (s) => ({
        segments: s.segments.map((seg) => (seg.id in corrected ? { ...seg, text: corrected[seg.id] } : seg)),
      }));
      toast.success(t('Lines corrected: {count}', { count: before.length }), {
        action: {
          label: t('Undo'),
          onClick: () => before.forEach((seg) => sessions.changeLine(session.id, seg.id, seg.text)),
        },
      });
    } catch (err) {
      showError(err);
    }
  };

  return { list, save, remove, correct: () => void correct() };
}

export type Words = ReturnType<typeof useWords>;
