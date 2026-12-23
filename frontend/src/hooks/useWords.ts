import { useEffect, useEffectEvent, useRef, useState } from 'react';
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

  // An answer from Go, or a click on Undo, can come when another session shows.
  const shown = useRef(sessionId);

  const change = (to: (list: Word[]) => Word[]) => {
    if (!sessionId || shown.current !== sessionId) return;
    setLoaded((prev) => ({ sessionId, list: to(prev?.sessionId === sessionId ? prev.list : NO_WORDS) }));
  };

  /** Reads the words of the session on the page. */
  const load = () => {
    const id = shown.current;
    if (!native || !id) return;
    backend
      .listWords(id)
      .then((words) => {
        if (shown.current === id) setLoaded({ sessionId: id, list: words });
      })
      .catch(showError);
  };
  const loadFirst = useEffectEvent(load);
  useEffect(() => {
    shown.current = sessionId;
    loadFirst();
  }, [sessionId]);
  useBackendEvent(backend.onDataChanged, load);

  // One change after the other. Clicking Remove also leaves the field and saves
  // it; if that came last in Go, the word would be back.
  const last = useRef<Promise<unknown>>(Promise.resolve());
  const inOrder = <T,>(call: () => Promise<T>): Promise<T> => {
    const next = last.current.then(call);
    last.current = next.catch(() => {});
    return next;
  };

  /** Adds a word (without an id), or changes one. */
  const save = async (word: Word): Promise<Word | null> => {
    try {
      const saved = native
        ? await inOrder(() => backend.saveWord(word))
        : { ...word, id: word.id || `word-${Date.now()}` };
      change((all) => (word.id ? all.map((w) => (w.id === saved.id ? saved : w)) : [...all, saved]));
      return saved;
    } catch (err) {
      showError(err);
      return null;
    }
  };

  const remove = async (word: Word) => {
    change((all) => all.filter((w) => w.id !== word.id));
    try {
      if (native) await inOrder(() => backend.deleteWord(word.id));
      toast(t('Deleted “{word}”', { word: word.text }), {
        action: {
          label: t('Undo'),
          onClick: () => {
            change((all) => [...all, word]);
            // A word for all sessions belongs in the list of another one, too.
            void save(word).then(load);
          },
        },
      });
    } catch (err) {
      load(); // It is still there.
      showError(err);
    }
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

  return { list, save, remove: (word: Word) => void remove(word), correct: () => void correct() };
}

export type Words = ReturnType<typeof useWords>;
