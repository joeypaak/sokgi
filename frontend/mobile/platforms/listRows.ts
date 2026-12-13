import type { Recording } from '../library';

export interface SessionListProps {
  sessions: Recording[];
  open: (session: Recording) => void;
  remove: (session: Recording) => void;
}

export function preview(session: Recording) {
  return (
    session.segments[0]?.text ||
    session.notes ||
    (session.kind === 'upload' ? 'Imported audio' : 'Audio recording')
  );
}
