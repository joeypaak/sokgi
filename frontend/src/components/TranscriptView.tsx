import { t, getLocale } from '../i18n';
import { platform } from '../platform';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AudioLines, Download } from 'lucide-react';
import {
  formatTimestamp,
  type FontSize,
  type Session,
  type TranscriptSegment,
} from '@sokgi/shared/session';

interface TranscriptViewProps {
  session: Session;
  showTimestamps: boolean;
  fontSize: FontSize;
  autoScroll: boolean;
  isRecording: boolean;
  liveText: string;
  liveTimestampSec: number;
  hasInstalledModel: boolean;
  hasSavedAudio: boolean;
  currentPlaybackSec: number;
  isPlaying: boolean;
  onStartRecording: () => void;
  onDownloadStarterModel: () => void;
  onOpenModelsSettings: () => void;
  onSeekAudio: (sec: number) => void;
  onUpdateSegment: (sessionId: string, segmentId: string, text: string) => void;
  onDeleteSegment: (sessionId: string, segmentId: string) => void;
}

export function TranscriptView({
  session,
  showTimestamps,
  fontSize,
  autoScroll,
  isRecording,
  liveText,
  liveTimestampSec,
  hasInstalledModel,
  hasSavedAudio,
  currentPlaybackSec,
  isPlaying,
  onStartRecording,
  onDownloadStarterModel,
  onOpenModelsSettings,
  onSeekAudio,
  onUpdateSegment,
  onDeleteSegment,
}: TranscriptViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const finishedRef = useRef(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Lines committed while recording "settle": they arrive soft (like the
  // live draft) and sharpen into ink. Remember which ids existed before so
  // only new lines animate, not a whole session on first open.
  const seenIdsRef = useRef<Set<string> | null>(null);
  const [settlingIds, setSettlingIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    seenIdsRef.current = new Set(session.segments.map((s) => s.id));
    setSettlingIds(new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id]);
  useEffect(() => {
    const seen = seenIdsRef.current;
    if (!seen) return;
    const fresh = session.segments.filter((s) => !seen.has(s.id)).map((s) => s.id);
    if (fresh.length === 0) return;
    fresh.forEach((id) => seen.add(id));
    if (!isRecording) return;
    setSettlingIds((prev) => new Set([...prev, ...fresh]));
    const t = window.setTimeout(() => {
      setSettlingIds((prev) => {
        const next = new Set(prev);
        fresh.forEach((id) => next.delete(id));
        return next;
      });
    }, 900);
    return () => window.clearTimeout(t);
  }, [session.segments, isRecording]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState<string>('');

  useEffect(() => {
    setEditingId(null);
    setDraftText('');
  }, [session.id]);

  useEffect(() => {
    if (!isRecording || !autoScroll || !scrollRef.current) return;
    scrollRef.current.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [session.segments.length, liveText, autoScroll, isRecording]);

  useLayoutEffect(() => {
    if (!editingId || !editorRef.current) return;
    const el = editorRef.current;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [editingId, draftText, fontSize]);

  const startEditing = (seg: TranscriptSegment) => {
    finishedRef.current = false;
    setEditingId(seg.id);
    setDraftText(seg.text);
    requestAnimationFrame(() => {
      const el = editorRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    });
  };

  const commitEdit = (seg: TranscriptSegment) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const trimmed = draftText.trim();
    setEditingId(null);
    if (!trimmed) {
      onDeleteSegment(session.id, seg.id);
    } else if (trimmed !== seg.text) {
      onUpdateSegment(session.id, seg.id, trimmed);
    }
  };

  const cancelEdit = () => {
    finishedRef.current = true;
    setEditingId(null);
    setDraftText('');
  };

  const handleTimestampClick = async (seg: TranscriptSegment) => {
    if (hasSavedAudio) {
      onSeekAudio(seg.timestampSec);
      return;
    }
    await navigator.clipboard
      ?.writeText(`${formatTimestamp(seg.timestampSec)}  ${seg.text}`)
      .catch(() => {});
    setCopiedId(seg.id);
    setTimeout(() => setCopiedId((curr) => (curr === seg.id ? null : curr)), 1200);
  };

  const isEmpty = session.segments.length === 0 && !isRecording && !liveText;

  return (
    <div className="transcript-scroll" ref={scrollRef}>
      <div key={session.id} className={`transcript-column font-${fontSize}`}>
        {isEmpty ? (
          <div className="empty-session">
            {session.kind === 'import' ? (
              <>
                <h2 className="empty-session-title">{t('No speech detected in this file')}</h2>
                <p className="empty-session-desc">
                  {t('You can re-transcribe this audio file with a different model or language from session settings.')}
                </p>
              </>
            ) : !hasInstalledModel ? (
              <>
                <span className="empty-mark" aria-hidden="true">
                  <AudioLines size={26} strokeWidth={2} />
                </span>
                <ol className="empty-steps">
                  <li>{t('Download a model')}</li>
                  <li>{t('Press Record')}</li>
                </ol>
                <h2 className="empty-session-title">{t('Download a local model to begin')}</h2>
                <p className="empty-session-desc">
                  {t('Sokgi recognizes speech right on your {device}. Download Cohere Transcribe 2 Nano (about 500 MB) to start transcribing Korean and English live.', { device: platform.device })}
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={onDownloadStarterModel}
                  >
                    <Download size={14} strokeWidth={1.7} />
                    <span>{t('Download Cohere Transcribe 2 Nano')}</span>
                  </button>
                  <button
                    type="button"
                    className="dock-pill-btn"
                    onClick={onOpenModelsSettings}
                  >
                    {t('Browse models')}
                  </button>
                </div>
              </>
            ) : (
              <>
                <span className="empty-mark" aria-hidden="true">
                  <AudioLines size={26} strokeWidth={2} />
                </span>
                <ol className="empty-steps">
                  <li className="is-done">{t('Download a model')}</li>
                  <li>{t('Press Record')}</li>
                </ol>
                <h2 className="empty-session-title">{t('Ready to transcribe locally')}</h2>
                <p className="empty-session-desc">
                  {t('Audio is processed directly on this device. Start recording when you are ready and spoken words will appear here in real time.')}
                </p>
                <button
                  type="button"
                  className="primary-btn"
                  onClick={onStartRecording}
                >
                  <span className="record-dot-static" />
                  <span>{t('Start recording')}</span>
                </button>
              </>
            )}
          </div>
        ) : (
          <>
            <PageHeader session={session} isRecording={isRecording} />
            <div className="transcript-list">
              {session.segments.map((seg, idx) => {
                const isEditing = editingId === seg.id;
                const nextStart =
                  session.segments[idx + 1]?.timestampSec ?? Number.POSITIVE_INFINITY;
                const isCurrentPlayback =
                  isPlaying &&
                  hasSavedAudio &&
                  currentPlaybackSec >= seg.timestampSec &&
                  currentPlaybackSec < nextStart;

                return (
                  <div
                    key={seg.id}
                    className={`transcript-row ${showTimestamps ? '' : 'no-timestamps'} ${isEditing ? 'is-editing' : ''} ${isCurrentPlayback ? 'is-playing' : ''} ${settlingIds.has(seg.id) ? 'is-settling' : ''}`}
                  >
                    {showTimestamps && (
                      <button
                        type="button"
                        className={`transcript-ts ${copiedId === seg.id || isCurrentPlayback ? 'is-copied' : ''}`}
                        onClick={() => handleTimestampClick(seg)}
                        title={
                          hasSavedAudio
                            ? t('Jump audio playback to this timestamp')
                            : t('Copy line with timestamp')
                        }
                      >
                        {copiedId === seg.id
                          ? 'Copied'
                          : formatTimestamp(seg.timestampSec)}
                      </button>
                    )}

                    {isEditing ? (
                      <textarea
                        ref={editorRef}
                        className="transcript-editor"
                        rows={1}
                        value={draftText}
                        onChange={(e) => setDraftText(e.target.value)}
                        onBlur={() => commitEdit(seg)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            commitEdit(seg);
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            e.stopPropagation();
                            cancelEdit();
                          }
                        }}
                        aria-label={`Edit transcript segment at ${formatTimestamp(seg.timestampSec)}`}
                      />
                    ) : (
                      <p
                        className="transcript-text transcript-text--editable"
                        tabIndex={0}
                        title={t('Click to edit')}
                        onClick={() => {
                          if (window.getSelection()?.toString()) return;
                          startEditing(seg);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            startEditing(seg);
                          }
                        }}
                      >
                        {seg.text}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {isRecording ? (
              <div
                className={`transcript-row transcript-live-row ${showTimestamps ? '' : 'no-timestamps'}`}
              >
                {showTimestamps && (
                  <span className="transcript-ts">
                    {formatTimestamp(liveTimestampSec)}
                  </span>
                )}
                <p className="transcript-text transcript-live-text">
                  {liveText ? (
                    <LiveWords text={liveText} />
                  ) : (
                    <span className="live-listening">{t('Listening…')}</span>
                  )}
                  <span className="live-cursor" aria-hidden="true" />
                </p>
              </div>
            ) : session.kind !== 'import' ? (
              <div
                className={`transcript-idle-cue ${showTimestamps ? '' : 'no-timestamps'}`}
              >
                {t('New words show here.')}
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

// PageHeader shows the session like a dated notebook page: a kicker line
// (date · time · length, or a LIVE badge) above a large title.
function PageHeader({ session, isRecording }: { session: Session; isRecording: boolean }) {
  const created = new Date(session.createdAt);
  const valid = !Number.isNaN(created.getTime());
  const locale = getLocale();
  const date = valid
    ? created.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' })
    : '';
  const time = valid ? created.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }) : '';
  const lines = session.segments.length;
  // Only the parts we actually know, so separators never dangle.
  const parts = [
    date,
    time,
    session.durationSec > 0 ? formatTimestamp(session.durationSec) : '',
    lines > 0 ? t('{n} lines', { n: lines }) : '',
  ].filter(Boolean);
  return (
    <header className="page-header">
      <div className="page-kicker">
        {isRecording && <span className="page-live-badge">{t('Live')}</span>}
        {parts.map((part, i) => (
          <span key={i} className="page-kicker-part">
            {i > 0 && <span className="page-kicker-sep" aria-hidden="true" />}
            {part}
          </span>
        ))}
      </div>
      <h1 className="page-title">{session.title}</h1>
    </header>
  );
}

// LiveWords splits the live draft into words. Each word is keyed by its
// position *and* its text, so React keeps words that did not change and
// mounts fresh spans (which run the CSS fade-in) only for new or revised
// words. Intl.Segmenter finds word boundaries even in Chinese and Japanese,
// which do not put spaces between words; spaces and punctuation are glued
// onto the word before them so line wrapping is unchanged.
const segmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter(undefined, { granularity: 'word' })
    : null;

function splitWords(text: string): { word: string; text: string }[] {
  if (!segmenter) {
    return (text.match(/\s*\S+\s*/g) ?? [text]).map((w) => ({ word: w.trim(), text: w }));
  }
  const out: { word: string; text: string }[] = [];
  for (const seg of segmenter.segment(text)) {
    const last = out[out.length - 1];
    if (seg.isWordLike || !last) out.push({ word: seg.segment, text: seg.segment });
    else last.text += seg.segment; // trailing space/punctuation: no re-fade
  }
  return out;
}

function LiveWords({ text }: { text: string }) {
  return (
    <>
      {splitWords(text).map((w, i) => (
        <span key={`${i}:${w.word}`} className="live-word">
          {w.text}
        </span>
      ))}
    </>
  );
}
