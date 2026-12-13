import { useMemo, useState } from 'react';
import type { Recording } from '../library';

export interface SessionListProps {
  sessions: Recording[];
  open: (session: Recording) => void;
  remove: (session: Recording) => void;
}

export type ListRow =
  Recording | { id: string; heading: string; toggle?: () => void; collapsed?: boolean };

export function useListRows(sessions: Recording[]) {
  const [collapsed, setCollapsed] = useState(false);
  return useMemo(() => {
    const pinned = sessions.filter((item) => item.pinned);
    const recent = sessions.filter((item) => !item.pinned);
    const rows: ListRow[] = [];
    if (pinned.length) {
      rows.push({
        id: 'pinned',
        heading: 'Pinned',
        collapsed,
        toggle: () => setCollapsed((value) => !value),
      });
      if (!collapsed) rows.push(...pinned);
    }
    if (recent.length) rows.push({ id: 'recent', heading: 'Recents' }, ...recent);
    return rows;
  }, [sessions, collapsed]);
}
