import { t } from '../i18n';
import { platform } from '../platform';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Download } from 'lucide-react';
import { useFollowEnd } from '../hooks/useFollowEnd';
import { useFollowPlaying } from '../hooks/useFollowPlaying';
import { hasKorean } from '../lib/korean';
import { LiveCursor, LiveWords, NOTHING, type Shown } from './LiveWords';
import { PlayingMark } from './PlayingMark';
import { SpeakerAvatar } from './SpeakerMenu';
import { TranscriptLines, type LineActions } from './TranscriptLines';
import { modelChoiceInfo } from '../domain/models';
import { formatTimestamp, getModelLabel, type Session } from '../domain/session';
import { person, speakerName } from '../domain/speakers';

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
  starterModel: string;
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
  starterModel,
  onDownloadStarterModel,
  onOpenModelsSettings,
  onSeekAudio,
  onUpdateSegment,
  onDeleteSegment,
  onRenameSpeaker,
  onSetSpeaker,
}: TranscriptViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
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
  const [isEditing, setIsEditing] = useState(false);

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
  useFollowPlaying(scrollRef, playing, isRecording || isEditing);

  // The lines skip drawing when nothing changed for them (see TranscriptLines).
  // So they get the same functions every time, which look up the newest ones.
  const newest = useRef({ onSeekAudio, onUpdateSegment, onDeleteSegment, onRenameSpeaker, onSetSpeaker });
  useLayoutEffect(() => {
    newest.current = { onSeekAudio, onUpdateSegment, onDeleteSegment, onRenameSpeaker, onSetSpeaker };
  });
  const id = session.id;
  const actions = useMemo<LineActions>(
    () => ({
      onSeek: (sec) => newest.current.onSeekAudio(sec),
      onChange: (segmentId, text) => newest.current.onUpdateSegment(id, segmentId, text),
      onDelete: (segmentId) => newest.current.onDeleteSegment(id, segmentId),
      onEditing: setIsEditing,
      onRenameSpeaker: (speaker, name) => newest.current.onRenameSpeaker(id, speaker, name),
      onSetSpeaker: (segmentIds, speaker) => newest.current.onSetSpeaker(id, segmentIds, speaker),
    }),
    [id],
  );

  const isEmpty = session.segments.length === 0 && !isRecording && !liveText;
  const lastSegmentId = session.segments[session.segments.length - 1]?.id;

  // With speakers, each block has a name on top, like in a chat.
  const names = session.speakerNames;
  const lastSpeaker = useMemo(() => {
    // A line without a speaker belongs to the previous speaker's block.
    for (let i = session.segments.length - 1; i >= 0; i--) {
      const speaker = session.segments[i].speaker;
      if (speaker) return person(speaker, names);
    }
    return null;
  }, [session.segments, names]);
  const withSpeakers = session.conversation && (lastSpeaker !== null || (isRecording && canRecognizeSpeakers));
  // The live line gets a name too when it isn't the person who spoke last.
  const speakingNow = person(liveSpeaker, names);
  const newVoice =
    withSpeakers && liveText && speakingNow && speakingNow !== lastSpeaker
      ? speakingNow
      : null;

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
                  {t('Download a model to transcribe speech directly on your {device}.', { device: platform.device })}
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={onDownloadStarterModel}
                  >
                    <Download size={14} strokeWidth={1.7} />
                    <span>{t('Download {model}', { model: t(modelChoiceInfo(starterModel)?.title ?? getModelLabel(starterModel)) })}</span>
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
            <TranscriptLines
              segments={session.segments}
              names={names}
              withSpeakers={withSpeakers}
              playingId={playingId}
              showTimestamps={showTimestamps}
              hasAudio={hasSavedAudio}
              settling={settling}
              actions={actions}
            />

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
