import type { SearchHit, SearchItem, SearchResults, Session } from '@sokgi/shared/session';
import { backend, isNative } from './backend';

/** Finds sessions and commands, best first. Go does it, with fzf's matching. */
export async function find(query: string, sessions: Session[], commands: SearchItem[]): Promise<SearchResults> {
  if (isNative()) return backend.search(query, commands);

  // The browser preview has no Go. Finding the exact text is enough there.
  const text = query.trim().toLowerCase();
  const exact = (items: SearchItem[]): SearchHit[] =>
    items
      .filter((item) => [item.title, ...item.lines].some((line) => line.toLowerCase().includes(text)))
      .map((item) => ({ id: item.id, title: item.title, titleMarks: [], snippet: item.lines[0] ?? '', snippetMarks: [], score: 1 }));
  return {
    sessions: exact(sessions.map((s) => ({ id: s.id, title: s.title, lines: s.segments.map((seg) => seg.text) }))),
    commands: exact(commands),
  };
}
