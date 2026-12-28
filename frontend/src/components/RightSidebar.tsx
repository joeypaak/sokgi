import { useMemo, type FocusEvent } from 'react';
import clsx from 'clsx';
import { t } from '../i18n';
import { RotateCcw, Trash2 } from 'lucide-react';
import {
  AUDIO_SOURCE_LABELS,
  formatTimestamp,
  getModelLabel,
  type ModelInfo,
  type Session,
} from '../domain/session';
import type { Words } from '../hooks/useWords';
import { MyWords } from './MyWords';

interface RightSidebarProps {
  session: Session | null;
  models: ModelInfo[];
  words: Words;
  isRetranscribing: boolean;
  isFloating?: boolean;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onUpdateNotes: (id: string, notes: string) => void;
  onDeleteAudio: (id: string) => void;
  onRetranscribe: (session: Session) => void;
}

/** A field of this sidebar that someone is typing in. */
const WRITING = '.inspector :is(input, textarea)';

export function RightSidebar({
  session,
  models,
  words,
  isRetranscribing,
  isFloating = false,
  onMouseEnter,
  onMouseLeave,
  onUpdateNotes,
  onDeleteAudio,
  onRetranscribe,
}: RightSidebarProps) {
  const panel = {
    className: clsx('inspector', isFloating && 'is-floating'),
    'aria-label': t('Session details'),
    onMouseEnter: isFloating ? onMouseEnter : undefined,
    // Stay open while someone writes in it, wherever the pointer is.
    onMouseLeave: () => {
      if (isFloating && !document.activeElement?.matches(WRITING)) onMouseLeave?.();
    },
    onBlur: (e: FocusEvent<HTMLElement>) => {
      // Switching to another app also blurs, but the field stays active.
      const stays = document.activeElement === e.target || e.relatedTarget?.closest('.inspector');
      if (isFloating && !stays && !e.currentTarget.matches(':hover')) onMouseLeave?.();
    },
  };

  const segments = session?.segments;
  const wordCount = useMemo(() => segments?.reduce(
    (sum, seg) => sum + (seg.text.match(/\S+/g)?.length ?? 0),
    0,
  ) ?? 0, [segments]);

  if (!session) {
    return (
      <aside {...panel}>
        <p className="inspector-section-title">{t('No session selected')}</p>
      </aside>
    );
  }

  return (
    <aside {...panel}>
      <div>
        <h3 className="inspector-section-title">{t('Session details')}</h3>
        <div className="inspector-meta">
          <div className="inspector-meta-row">
            <span className="inspector-meta-label">{t('Processing')}</span>
            <span className="inspector-meta-value">{t('On-device')}</span>
          </div>
          <div className="inspector-meta-row">
            <span className="inspector-meta-label">{t('Model')}</span>
            <span className="inspector-meta-value">
              {getModelLabel(session.model, models)}
            </span>
          </div>
          <div className="inspector-meta-row">
            <span className="inspector-meta-label">{t('Language')}</span>
            <span className="inspector-meta-value">{t(models.find((m) => m.id === session.model)?.language || session.language)}</span>
          </div>
          <div className="inspector-meta-row">
            <span className="inspector-meta-label">{t('Input')}</span>
            <span className="inspector-meta-value">
              {session.kind === 'import'
                ? t('Imported file')
                : t(AUDIO_SOURCE_LABELS[session.audioSource])}
            </span>
          </div>
          <div className="inspector-meta-row">
            <span className="inspector-meta-label">{t('Duration')}</span>
            <span className="inspector-meta-value">
              {formatTimestamp(session.durationSec)}
            </span>
          </div>
          <div className="inspector-meta-row">
            <span className="inspector-meta-label">{t('Words')}</span>
            <span className="inspector-meta-value">{wordCount}</span>
          </div>
          <div className="inspector-meta-row">
            <span className="inspector-meta-label">{t('Saved audio')}</span>
            <span className="inspector-meta-value">
              {session.audioPath
                ? (session.audioFormat ?? 'audio').toUpperCase()
                : t('None')}
            </span>
          </div>
        </div>

        {session.audioPath && (
          <div className="inspector-actions">
            <button
              type="button"
              className="dock-pill-btn"
              disabled={isRetranscribing}
              onClick={() => onRetranscribe(session)}
            >
              <RotateCcw size={13} strokeWidth={1.7} />
              <span>{isRetranscribing ? t('Re-transcribing...') : t('Re-transcribe')}</span>
            </button>
            <button
              type="button"
              className="dock-pill-btn popover-item--danger"
              onClick={() => onDeleteAudio(session.id)}
            >
              <Trash2 size={13} strokeWidth={1.7} />
              <span>{t('Delete audio')}</span>
            </button>
          </div>
        )}
      </div>

      <MyWords key={session.id} session={session} models={models} words={words} />

      <div>
        <h3 className="inspector-section-title">{t('Session notes')}</h3>
        <textarea
          className="inspector-notes"
          value={session.notes}
          onChange={(e) => onUpdateNotes(session.id, e.target.value)}
          placeholder={t('Add notes, key terms, or follow-ups for this session...')}
        />
      </div>
    </aside>
  );
}
