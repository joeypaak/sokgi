import { useState } from 'react';
import type { AppMode, Session } from '../domain/session';
import { isNative } from '../lib/backend';
import { closePopups } from '../lib/popups';

/** A page is a session, or the Import screen (import without a session). */
interface Page {
  mode: AppMode;
  sessionId: string | null;
}

const FIRST_DEMO_PAGE: Page = { mode: 'live', sessionId: 'harry-potter' };

/** Before another session shows: close the menus and panels of this one. */
const closePagePopups = () => closePopups({ keep: ['settings', 'search'] });

/** Which page is open, and the way back to the ones before it. */
export function useNavigation(sessions: Session[]) {
  const first = isNative() ? null : FIRST_DEMO_PAGE;
  const [mode, setMode] = useState<AppMode>('live');
  // Both modes remember their own session.
  const [liveId, setLiveId] = useState(first?.sessionId ?? '');
  const [importId, setImportId] = useState<string | null>(null);
  const [history, setHistory] = useState<{ pages: Page[]; index: number }>({
    pages: first ? [first] : [],
    index: first ? 0 : -1,
  });

  const liveSessions = sessions.filter((s) => s.kind !== 'import');
  const importSessions = sessions.filter((s) => s.kind === 'import');
  const liveSession = liveSessions.find((s) => s.id === liveId) ?? liveSessions[0] ?? null;
  const importSession = importSessions.find((s) => s.id === importId) ?? null;

  /** Shows a page, but doesn't remember it for the back button. */
  const show = ({ mode, sessionId }: Page) => {
    setMode(mode);
    if (mode === 'import') setImportId(sessionId);
    else if (sessionId) setLiveId(sessionId);
  };

  const open = (page: Page) => {
    show(page);
    closePagePopups();
    setHistory((prev) => {
      const pages = prev.pages.slice(0, prev.index + 1);
      const last = pages[pages.length - 1];
      if (last && last.mode === page.mode && last.sessionId === page.sessionId) return prev;
      return { pages: [...pages, page], index: pages.length };
    });
  };

  /** Goes back (-1) or forward (1) through the pages that were open. */
  const step = (by: -1 | 1) => {
    closePagePopups();
    const page = history.pages[history.index + by];
    if (!page) return;
    show(page);
    setHistory({ ...history, index: history.index + by });
  };

  return {
    mode,
    /** What the sidebar lists. */
    listed: mode === 'import' ? importSessions : liveSessions,
    liveSession,
    /** The session on the page; null on the Import screen. */
    session: mode === 'import' ? importSession : liveSession,
    canGoBack: history.index > 0,
    canGoForward: history.index < history.pages.length - 1,
    goBack: () => step(-1),
    goForward: () => step(1),
    show,
    setMode,
    openMode: (next: AppMode) => {
      closePagePopups();
      setMode(next);
    },
    openSession: (
      id: string,
      kind: AppMode = sessions.find((s) => s.id === id)?.kind === 'import' ? 'import' : 'live',
    ) => open({ mode: kind, sessionId: id }),
    openNewImport: () => open({ mode: 'import', sessionId: null }),
    /** When the app starts: the first page there is. */
    start: (sessionId: string) => {
      setLiveId(sessionId);
      setHistory({ pages: [{ mode: 'live', sessionId }], index: 0 });
    },
    /** When a session is deleted: the next one takes its place. */
    leave: (id: string) => {
      if (id === liveId) setLiveId(liveSessions.find((s) => s.id !== id)?.id ?? '');
      if (id === importId) setImportId(importSessions.find((s) => s.id !== id)?.id ?? null);
    },
  };
}
