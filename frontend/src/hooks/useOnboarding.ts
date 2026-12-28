import { useState } from 'react';
import { selectable } from '../domain/models';
import { type AppSettings, type ModelInfo, type Session } from '../domain/session';
import { t } from '../i18n';

/** The onboarding: when it shows, and the session of the first recording. */
export function useOnboarding({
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
        saved.sessions.length === 0 && !saved.models.some((m) => selectable(m) && m.installed);
      if (isNew && !saved.settings.onboarded) setOpen(true);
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
      if (!settings.onboarded) updateSettings({ onboarded: true });
      if (session) openSession(session.id);
      setOpen(false);
    },
  };
}
