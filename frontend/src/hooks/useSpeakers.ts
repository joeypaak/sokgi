import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Session } from '../domain/session';
import { SPEAKER_MODEL_ID } from '../domain/speakers';
import { t } from '../i18n';
import { backend, isNative } from '../lib/backend';
import { showError } from '../lib/errors';
import type { useModels } from './useModels';
import type { Sessions } from './useSessions';

/**
 * Speakers are recognized while transcribing. This is for lines that are older
 * than that: someone turned Conversation mode on later, or the model wasn't
 * there yet.
 */
export function useSpeakers({
  session,
  isRecording,
  models: { downloads, canRecognizeSpeakers },
  updateSession,
}: {
  /** The session on the page. */
  session: Session | null;
  /** That session is being recorded. */
  isRecording: boolean;
  models: ReturnType<typeof useModels>;
  updateSession: Sessions['update'];
}) {
  const native = isNative();
  const [finding, setFinding] = useState<string | null>(null);
  const tried = useRef(new Set<string>());

  const find = useEffectEvent((id: string) => {
    if (tried.current.has(id)) return;
    tried.current.add(id); // Once is enough if nobody is found.
    setFinding(id);
    backend
      .recognizeSpeakers(id)
      .then(({ segments }) => {
        const found = new Map(segments.map((s) => [s.id, s.speaker]));
        updateSession(id, (s) => ({
          segments: s.segments.map((seg) => ({ ...seg, speaker: seg.speaker ?? found.get(seg.id) })),
        }));
      })
      .catch(showError)
      .finally(() => setFinding((now) => (now === id ? null : now)));
  });

  const isMissing =
    native &&
    canRecognizeSpeakers &&
    !isRecording &&
    session?.conversation &&
    session.audioPath &&
    session.segments.length > 0 &&
    !session.segments.some((s) => s.speaker);
  const missingId = isMissing ? session.id : null;
  useEffect(() => {
    if (missingId) find(missingId);
  }, [missingId]);

  /** What to say under the Conversation switch, if it is on. */
  const status = (options: { conversation: boolean; id?: string }): string | null => {
    if (!options.conversation || !native) return null;
    const download = downloads[SPEAKER_MODEL_ID];
    if (download?.status === 'downloading') {
      return t('Downloading the speaker model… {percent}%', {
        percent: Math.round(download.percent),
      });
    }
    if (!canRecognizeSpeakers) return t("The speaker model isn't downloaded yet.");
    if (options.id && options.id === finding) return t('Finding out who speaks…');
    return null;
  };

  return {
    status,
    /** Looks for speakers in this session again, the next time it is needed. */
    retry: (id: string) => tried.current.delete(id),
  };
}
