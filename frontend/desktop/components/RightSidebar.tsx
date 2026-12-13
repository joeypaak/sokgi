import { RotateCcw, Trash2 } from 'lucide-react';
import {
  AUDIO_SOURCE_LABELS,
  formatTimestamp,
  getModelLabel,
  type ModelInfo,
  type Session,
} from '../../../core/session';

interface RightSidebarProps {
  session: Session | null;
  models: ModelInfo[];
  isRetranscribing: boolean;
  onUpdateNotes: (id: string, notes: string) => void;
  onDeleteAudio: (id: string) => void;
  onRetranscribe: (id: string) => void;
}

export function RightSidebar({
  session,
  models,
  isRetranscribing,
  onUpdateNotes,
  onDeleteAudio,
  onRetranscribe,
}: RightSidebarProps) {
  if (!session) {
    return (
      <aside className="inspector" aria-label="Session details">
        <p className="inspector-section-title">No session selected</p>
      </aside>
    );
  }

  const wordCount = session.segments.reduce(
    (sum, seg) => sum + seg.text.trim().split(/\s+/).filter(Boolean).length,
    0,
  );

  return (
    <aside className="inspector" aria-label="Session details">
      <div>
        <h3 className="inspector-section-title">Session details</h3>
        <div className="inspector-meta">
          <div className="inspector-meta-row">
            <span className="inspector-meta-label">Processing</span>
            <span className="inspector-meta-value">On-device</span>
          </div>
          <div className="inspector-meta-row">
            <span className="inspector-meta-label">Model</span>
            <span className="inspector-meta-value">
              {getModelLabel(session.model, models)}
            </span>
          </div>
          <div className="inspector-meta-row">
            <span className="inspector-meta-label">Language</span>
            <span className="inspector-meta-value">{session.language}</span>
          </div>
          <div className="inspector-meta-row">
            <span className="inspector-meta-label">Input</span>
            <span className="inspector-meta-value">
              {session.kind === 'upload'
                ? 'Uploaded file'
                : AUDIO_SOURCE_LABELS[session.audioSource]}
            </span>
          </div>
          <div className="inspector-meta-row">
            <span className="inspector-meta-label">Duration</span>
            <span className="inspector-meta-value">
              {formatTimestamp(session.durationSec)}
            </span>
          </div>
          <div className="inspector-meta-row">
            <span className="inspector-meta-label">Words</span>
            <span className="inspector-meta-value">{wordCount}</span>
          </div>
          <div className="inspector-meta-row">
            <span className="inspector-meta-label">Saved audio</span>
            <span className="inspector-meta-value">
              {session.audioPath
                ? (session.audioFormat ?? 'audio').toUpperCase()
                : 'None'}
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
              <span>{isRetranscribing ? 'Re-transcribing...' : 'Re-transcribe'}</span>
            </button>
            <button
              type="button"
              className="dock-pill-btn popover-item--danger"
              onClick={() => onDeleteAudio(session.id)}
            >
              <Trash2 size={13} strokeWidth={1.7} />
              <span>Delete audio</span>
            </button>
          </div>
        )}
      </div>

      <div>
        <h3 className="inspector-section-title">Session notes</h3>
        <textarea
          className="inspector-notes"
          value={session.notes}
          onChange={(e) => onUpdateNotes(session.id, e.target.value)}
          placeholder="Add notes, key terms, or follow-ups for this session..."
        />
      </div>
    </aside>
  );
}
