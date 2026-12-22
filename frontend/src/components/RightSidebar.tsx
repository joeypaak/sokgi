import { useRef } from 'react';
import clsx from 'clsx';
import { t } from '../i18n';
import { RotateCcw, Trash2 } from 'lucide-react';
import {
  AUDIO_SOURCE_LABELS,
  formatTimestamp,
  getModelLabel,
  type ModelInfo,
  type Session,
} from '@sokgi/shared/session';

interface RightSidebarProps {
  session: Session | null;
  models: ModelInfo[];
  isRetranscribing: boolean;
  isFloating?: boolean;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onUpdateNotes: (id: string, notes: string) => void;
  onDeleteAudio: (id: string) => void;
  onRetranscribe: (id: string) => void;
}

export function RightSidebar({
  session,
  models,
  isRetranscribing,
  isFloating = false,
  onMouseEnter,
  onMouseLeave,
  onUpdateNotes,
  onDeleteAudio,
  onRetranscribe,
}: RightSidebarProps) {
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const panel = {
    className: clsx('inspector', isFloating && 'is-floating'),
    'aria-label': t('Session details'),
    onMouseEnter: isFloating ? onMouseEnter : undefined,
    // Stay open while someone writes notes, wherever the pointer is.
    onMouseLeave: () => {
      if (isFloating && document.activeElement !== notesRef.current) onMouseLeave?.();
    },
  };

  if (!session) {
    return (
      <aside {...panel}>
        <p className="inspector-section-title">{t('No session selected')}</p>
      </aside>
    );
  }

  const wordCount = session.segments.reduce(
    (sum, seg) => sum + seg.text.trim().split(/\s+/).filter(Boolean).length,
    0,
  );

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
            <span className="inspector-meta-value">{t(session.language)}</span>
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
              onClick={() => onRetranscribe(session.id)}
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

      <div>
        <h3 className="inspector-section-title">{t('Session notes')}</h3>
        <textarea
          ref={notesRef}
          className="inspector-notes"
          onBlur={(e) => {
            // Switching to another app also blurs, but the notes stay active.
            const switchedApp = document.activeElement === e.currentTarget;
            const pointerInside = e.currentTarget.closest('.inspector')?.matches(':hover');
            if (isFloating && !switchedApp && !pointerInside) onMouseLeave?.();
          }}
          value={session.notes}
          onChange={(e) => onUpdateNotes(session.id, e.target.value)}
          placeholder={t('Add notes, key terms, or follow-ups for this session...')}
        />
      </div>
    </aside>
  );
}
