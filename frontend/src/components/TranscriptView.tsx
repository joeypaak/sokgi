import { t } from '../i18n';
import { platform } from '../platform';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { backend } from '../lib/backend';
import { showError } from '../lib/errors';
import { clickedSelection, openContextMenu } from '../lib/contextMenu';
import { useFollowEnd } from '../hooks/useFollowEnd';
import { useFollowPlaying } from '../hooks/useFollowPlaying';
import { hasKorean } from '../lib/korean';
import { LiveCursor, LiveWords, NOTHING, type Shown } from './LiveWords';
import { PlayingMark } from './PlayingMark';
import { SpeakerAvatar, SpeakerMenu } from './SpeakerMenu';
import {
  formatTimestamp,
  type Session,
  type TranscriptSegment,
} from '../domain/session';
import { hasSpeakers, person, speakerBlocks, speakerName } from '../domain/speakers';

interface TranscriptViewProps {
  session: Session;
  showTimestamps: boolean;
  fontSize: number;
  autoScroll: boolean;
  isRecording: boolean;
  liveText: string;
  liveTimestampSec: number;
  /** Who is speaking now, or null when that isn't known (yet). */
  liveSpeaker: string | null;
  /** The speaker model is there, so names will show while recording. */
  canRecognizeSpeakers: boolean;
  isStarting: boolean;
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
  onRenameSpeaker: (sessionId: string, speaker: string, name: string) => void;
  /** null stands for somebody who hasn't spoken before. */
  onSetSpeaker: (sessionId: string, segmentIds: string[], speaker: string | null) => void;
}

export function TranscriptView({
  session,
  showTimestamps,
  fontSize,
  autoScroll,
  isRecording,
  liveText,
  liveTimestampSec,
  liveSpeaker,
  canRecognizeSpeakers,
  isStarting,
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
  onRenameSpeaker,
  onSetSpeaker,
}: TranscriptViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const finishedRef = useRef(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Lines committed while recording "settle": they arrive soft (like the
  // live draft) and sharpen into ink. Remember which ids existed before so
  // only new lines animate, not a whole session on first open.
  //
  // These are layout effects, which run before the screen is painted. With
  // useEffect, a new line would show at full strength for a moment first.
  const seenIdsRef = useRef<Set<string> | null>(null);
  const liveWordsRef = useRef<Shown>(NOTHING);
  const draftRef = useRef<Shown>(NOTHING);
  // The id of each settling line, and the live words it took the place of.
  const [settling, setSettling] = useState<Map<string, Shown>>(new Map());
  useLayoutEffect(() => {
    seenIdsRef.current = new Set(session.segments.map((s) => s.id));
    setSettling(new Map());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id]);
  useLayoutEffect(() => {
    const seen = seenIdsRef.current;
    if (!seen) return;
    const fresh = session.segments.filter((s) => !seen.has(s.id)).map((s) => s.id);
    if (fresh.length === 0) return;
    fresh.forEach((id) => seen.add(id));
    if (!isRecording) return;
    const draft = draftRef.current;
    // One live line can turn into several. The first takes its place; for the
    // others, only remember which words were there, not where.
    const elsewhere = { ...draft, words: draft.words.map((w) => ({ ...w, box: undefined })) };
    const added = fresh.map((id, i) => [id, i === 0 ? draft : elsewhere] as const);
    setSettling((prev) => new Map([...prev, ...added]));
    window.setTimeout(() => {
      setSettling((prev) => {
        const next = new Map(prev);
        fresh.forEach((id) => next.delete(id));
        return next;
      });
    }, 900);
  }, [session.segments, isRecording]);
  // Comes after the effect above, so that one still sees the draft from before.
  useLayoutEffect(() => {
    draftRef.current = liveText ? liveWordsRef.current : NOTHING;
  }, [liveText]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState<string>('');

  useEffect(() => {
    setEditingId(null);
    setDraftText('');
  }, [session.id]);

  useFollowEnd(scrollRef, isRecording && autoScroll, [
    session.segments,
    liveText,
    liveSpeaker,
    fontSize,
  ]);

  // The line that is playing: the last one that has started.
  let playing: number | null = null;
  if (isPlaying && hasSavedAudio) {
    const next = session.segments.findIndex((seg) => seg.timestampSec > currentPlaybackSec);
    const last = (next === -1 ? session.segments.length : next) - 1;
    if (last >= 0) playing = last;
  }
  const playingId = playing === null ? null : session.segments[playing].id;
  useFollowPlaying(scrollRef, playing, isRecording || editingId !== null);

  useLayoutEffect(() => {
    if (!editingId || !editorRef.current) return;
    const el = editorRef.current;
    el.style.height = 'auto';
    // scrollHeight is a whole number, but a line can be 26.66px tall. Count the
    // lines and use their exact height, so the lines below don't shift.
    const lineHeight = parseFloat(getComputedStyle(el).lineHeight);
    const lines = Math.round(el.scrollHeight / lineHeight);
    el.style.height = `${lines * lineHeight}px`;
  }, [editingId, draftText, fontSize]);

  // Put the cursor at the end of the line as soon as its text box is there.
  useLayoutEffect(() => {
    const el = editorRef.current;
    if (!editingId || !el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [editingId]);

  const startEditing = (seg: TranscriptSegment) => {
    finishedRef.current = false;
    setEditingId(seg.id);
    setDraftText(seg.text);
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

  const openLineMenu = (e: React.MouseEvent<HTMLElement>, seg: TranscriptSegment) => {
    const copy = (text: string) => {
      backend
        .copyText(text)
        .then(() => toast.success(t('Copied')))
        .catch(showError);
    };
    const selected = clickedSelection(e);
    openContextMenu(e, [
      selected !== '' && { label: t('Copy selection'), onClick: () => copy(selected) },
      { label: t('Copy line'), onClick: () => copy(seg.text) },
      'line',
      hasSavedAudio && { label: t('Play from here'), onClick: () => onSeekAudio(seg.timestampSec) },
      { label: t('Edit'), onClick: () => startEditing(seg) },
    ]);
  };

  const isEmpty = session.segments.length === 0 && !isRecording && !liveText;
  const lastSegmentId = session.segments[session.segments.length - 1]?.id;

  // With speakers, each block has a name on top, like in a chat.
  const names = session.speakerNames;
  const withSpeakers =
    hasSpeakers(session) || (isRecording && session.conversation && canRecognizeSpeakers);
  const blocks = withSpeakers ? speakerBlocks(session) : [];
  const people = [...new Set(session.segments.map((s) => person(s.speaker, names)))]
    .filter((p) => p !== null)
    .sort((a, b) => Number(a) - Number(b));
  // The live line gets a name too when it isn't the person who spoke last.
  const speakingNow = person(liveSpeaker, names);
  const newVoice =
    withSpeakers && liveText && speakingNow && speakingNow !== blocks[blocks.length - 1]?.speaker
      ? speakingNow
      : null;

  const timeButton = (seg: TranscriptSegment, className: string, highlighted = false) => (
    <button
      type="button"
      className={clsx(className, (copiedId === seg.id || highlighted) && 'is-copied')}
      onClick={() => handleTimestampClick(seg)}
      title={
        hasSavedAudio
          ? t('Jump audio playback to this timestamp')
          : t('Copy line with timestamp')
      }
    >
      {copiedId === seg.id ? t('Copied') : formatTimestamp(seg.timestampSec)}
    </button>
  );

  const line = (seg: TranscriptSegment) => {
    const isEditing = editingId === seg.id;
    const isCurrentPlayback = seg.id === playingId;

    return (
      <div
        key={seg.id}
        className={`transcript-row ${showTimestamps ? '' : 'no-timestamps'} ${isEditing ? 'is-editing' : ''} ${isCurrentPlayback ? 'is-playing' : ''} ${settling.has(seg.id) ? 'is-settling' : ''} ${settling.get(seg.id)?.words.length ? 'was-live' : ''}`}
        onContextMenu={(e) => openLineMenu(e, seg)}
      >
        {showTimestamps && timeButton(seg, 'transcript-ts', isCurrentPlayback)}

        {isEditing ? (
          <textarea
            ref={editorRef}
            className={clsx('transcript-editor', hasKorean(draftText) && 'whole-words')}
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
            className={clsx(
              'transcript-text transcript-text--editable',
              hasKorean(seg.text) && 'whole-words',
            )}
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
            {settling.has(seg.id) ? (
              <LiveWords text={seg.text} before={settling.get(seg.id)} />
            ) : (
              seg.text
            )}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="transcript-scroll" ref={scrollRef}>
      <div
        className={clsx(
          'transcript-column',
          !isEmpty && 'has-lines',
          withSpeakers ? 'has-speakers' : showTimestamps && 'has-times',
        )}
        style={{ '--transcript-size': fontSize } as React.CSSProperties}
      >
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
                <h2 className="empty-session-title">{t('Ready to transcribe locally')}</h2>
                <p className="empty-session-desc">
                  {t('Audio is processed directly on this device. Start recording when you are ready and spoken words will appear here in real time.')}
                </p>
                <button
                  type="button"
                  className={clsx('primary-btn', isStarting && 'is-changing')}
                  aria-disabled={isStarting}
                  onClick={onStartRecording}
                >
                  {isStarting ? (
                    <span className="spinner" aria-hidden="true" />
                  ) : (
                    <span className="record-dot-static" />
                  )}
                  <span>{isStarting ? t('Starting…') : t('Start recording')}</span>
                </button>
              </>
            )}
          </div>
        ) : (
          <>
            <PlayingMark key={session.id} line={playingId} />
            {withSpeakers ? (
              <div className="transcript-blocks">
                {blocks.map((block) => (
                  <section className="speaker-block" key={block.segments[0].id}>
                    <div className="speaker-head">
                      <SpeakerMenu
                        speaker={block.speaker}
                        names={names}
                        people={people}
                        onRename={(name) => onRenameSpeaker(session.id, block.speaker!, name)}
                        onReassign={(speaker) =>
                          onSetSpeaker(session.id, block.segments.map((s) => s.id), speaker)
                        }
                      />
                      {showTimestamps && timeButton(block.segments[0], 'speaker-time')}
                    </div>
                    {block.segments.map(line)}
                  </section>
                ))}
              </div>
            ) : (
              <div className="transcript-list">{session.segments.map(line)}</div>
            )}

            {isRecording ? (
              <div className={clsx(withSpeakers && 'speaker-block is-live', newVoice && 'is-new')}>
                {newVoice && (
                  <div className="speaker-head">
                    <span className="speaker-who">
                      <SpeakerAvatar speaker={newVoice} names={names} />
                      <span className="speaker-name">{speakerName(newVoice, names)}</span>
                    </span>
                    {showTimestamps && (
                      <span className="speaker-time">{formatTimestamp(liveTimestampSec)}</span>
                    )}
                  </div>
                )}
                <div
                  className={`transcript-row transcript-live-row ${showTimestamps ? '' : 'no-timestamps'}`}
                >
                  {showTimestamps && (
                    <span className="transcript-ts">
                      {formatTimestamp(liveTimestampSec)}
                    </span>
                  )}
                  <p
                    className={clsx(
                      'transcript-text transcript-live-text',
                      hasKorean(liveText) && 'whole-words',
                    )}
                  >
                    {/* A new key when a line is finished: that line takes over the
                        words, and here a new one begins. */}
                    <span key={lastSegmentId} className={liveText ? '' : 'live-listening'}>
                      <LiveWords
                        text={liveText}
                        placeholder={t('Listening…')}
                        shown={liveWordsRef}
                      />
                    </span>
                    <LiveCursor position={`${lastSegmentId} ${newVoice} ${liveText}`} />
                  </p>
                </div>
              </div>
            ) : session.kind !== 'import' ? (
              <div
                className={`transcript-idle-cue ${showTimestamps ? '' : 'no-timestamps'} ${withSpeakers ? 'with-speakers' : ''}`}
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
