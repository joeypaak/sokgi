import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { toast } from 'sonner';
import { formatTimestamp, type TranscriptSegment } from '../domain/session';
import { person, speakerBlocks, type SpeakerBlock, type SpeakerNames } from '../domain/speakers';
import { t, useT } from '../i18n';
import { backend } from '../lib/backend';
import { clickedSelection, openContextMenu } from '../lib/contextMenu';
import { showError } from '../lib/errors';
import { hasKorean } from '../lib/korean';
import { LiveWords, type Shown } from './LiveWords';
import { SpeakerMenu } from './SpeakerMenu';

export interface LineActions {
  onSeek: (sec: number) => void;
  onChange: (segmentId: string, text: string) => void;
  onDelete: (segmentId: string) => void;
  onEditing: (isEditing: boolean) => void;
  onRenameSpeaker: (speaker: string, name: string) => void;
  /** null stands for somebody who hasn't spoken before. */
  onSetSpeaker: (segmentIds: string[], speaker: string | null) => void;
}

/** The time of a line. A click plays from there, or copies the line. */
function TimeButton({
  segment,
  hasAudio,
  className,
  highlighted = false,
  onSeek,
}: {
  segment: TranscriptSegment;
  hasAudio: boolean;
  className: string;
  highlighted?: boolean;
  onSeek: LineActions['onSeek'];
}) {
  const [copied, setCopied] = useState(false);
  const time = formatTimestamp(segment.timestampSec);

  const onClick = async () => {
    if (hasAudio) {
      onSeek(segment.timestampSec);
      return;
    }
    await navigator.clipboard?.writeText(`${time}  ${segment.text}`).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  return (
    <button
      type="button"
      className={clsx(className, (copied || highlighted) && 'is-copied')}
      onClick={onClick}
      title={hasAudio ? t('Jump audio playback to this timestamp') : t('Copy line with timestamp')}
    >
      {copied ? t('Copied') : time}
    </button>
  );
}

interface LineProps {
  segment: TranscriptSegment;
  isPlaying: boolean;
  showTimestamps: boolean;
  hasAudio: boolean;
  /** Set while a new line settles: the live words it took the place of. */
  before: Shown | undefined;
  actions: LineActions;
}

/**
 * One line, which becomes a text box when you click it.
 *
 * memo: React skips a line if everything it gets is the same as last time.
 * Otherwise, a long lecture would redraw thousands of lines for each new word.
 */
const Line = memo(function Line({
  segment,
  isPlaying,
  showTimestamps,
  hasAudio,
  before,
  actions,
}: LineProps) {
  useT(); // A skipped line wouldn't notice that the language changed.
  const editorRef = useRef<HTMLTextAreaElement>(null);
  /** What is in the text box, or null when the line isn't being edited. */
  const [draft, setDraft] = useState<string | null>(null);
  const isEditing = draft !== null;
  // Enter and Escape remove the text box, and then it also loses the focus.
  const finished = useRef(false);

  const startEditing = () => {
    finished.current = false;
    setDraft(segment.text);
  };

  const commitEdit = () => {
    if (finished.current || draft === null) return;
    finished.current = true;
    setDraft(null);
    const text = draft.trim();
    if (!text) actions.onDelete(segment.id);
    else if (text !== segment.text) actions.onChange(segment.id, text);
  };

  const cancelEdit = () => {
    finished.current = true;
    setDraft(null);
  };

  useLayoutEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    el.style.height = 'auto';
    // scrollHeight is a whole number, but a line can be 26.66px tall. Count the
    // lines and use their exact height, so the lines below don't shift.
    const lineHeight = parseFloat(getComputedStyle(el).lineHeight);
    const lines = Math.round(el.scrollHeight / lineHeight);
    el.style.height = `${lines * lineHeight}px`;
  }, [draft]);

  // Put the cursor at the end of the line as soon as its text box is there.
  useLayoutEffect(() => {
    if (!isEditing) return;
    const el = editorRef.current!;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    actions.onEditing(true);
    return () => actions.onEditing(false);
  }, [isEditing, actions]);

  const openMenu = (e: React.MouseEvent<HTMLElement>) => {
    const copy = (text: string) => {
      backend
        .copyText(text)
        .then(() => toast.success(t('Copied')))
        .catch(showError);
    };
    const selected = clickedSelection(e);
    openContextMenu(e, [
      selected !== '' && { label: t('Copy selection'), onClick: () => copy(selected) },
      { label: t('Copy line'), onClick: () => copy(segment.text) },
      'line',
      hasAudio && { label: t('Play from here'), onClick: () => actions.onSeek(segment.timestampSec) },
      { label: t('Edit'), onClick: startEditing },
    ]);
  };

  return (
    <div
      className={clsx(
        'transcript-row',
        !showTimestamps && 'no-timestamps',
        isEditing && 'is-editing',
        isPlaying && 'is-playing',
        before && 'is-settling',
        before?.words.length && 'was-live',
      )}
      onContextMenu={openMenu}
    >
      {showTimestamps && (
        <TimeButton
          segment={segment}
          hasAudio={hasAudio}
          className="transcript-ts"
          highlighted={isPlaying}
          onSeek={actions.onSeek}
        />
      )}

      {isEditing ? (
        <textarea
          ref={editorRef}
          className={clsx('transcript-editor', hasKorean(draft) && 'whole-words')}
          rows={1}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitEdit}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              commitEdit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              cancelEdit();
            }
          }}
          aria-label={`Edit transcript segment at ${formatTimestamp(segment.timestampSec)}`}
        />
      ) : (
        <p
          className={clsx(
            'transcript-text transcript-text--editable',
            hasKorean(segment.text) && 'whole-words',
          )}
          tabIndex={0}
          title={t('Click to edit')}
          onClick={() => {
            if (window.getSelection()?.toString()) return;
            startEditing();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              startEditing();
            }
          }}
        >
          {before ? <LiveWords text={segment.text} before={before} /> : segment.text}
        </p>
      )}
    </div>
  );
});

interface LinesProps {
  playingId: string | null;
  showTimestamps: boolean;
  hasAudio: boolean;
  /** New lines, and the live words each of them took the place of. */
  settling: Map<string, Shown>;
  actions: LineActions;
}

function Lines({ segments, playingId, settling, ...rest }: LinesProps & { segments: TranscriptSegment[] }) {
  return segments.map((segment) => (
    <Line
      key={segment.id}
      segment={segment}
      isPlaying={segment.id === playingId}
      before={settling.get(segment.id)}
      {...rest}
    />
  ));
}

/** What one person says, with the name above it, like in a chat. */
const Block = memo(function Block({
  block: { speaker, segments },
  names,
  people,
  ...lines
}: LinesProps & { block: SpeakerBlock; names: SpeakerNames; people: string[] }) {
  useT();
  const { showTimestamps, hasAudio, actions } = lines;
  return (
    <section className="speaker-block">
      <div className="speaker-head">
        <SpeakerMenu
          speaker={speaker}
          names={names}
          people={people}
          onRename={(name) => actions.onRenameSpeaker(speaker!, name)}
          onReassign={(to) => actions.onSetSpeaker(segments.map((s) => s.id), to)}
        />
        {showTimestamps && (
          <TimeButton
            segment={segments[0]}
            hasAudio={hasAudio}
            className="speaker-time"
            onSeek={actions.onSeek}
          />
        )}
      </div>
      <Lines segments={segments} {...lines} />
    </section>
  );
});

/** All finished lines. The one that is being said is in TranscriptView. */
export const TranscriptLines = memo(function TranscriptLines({
  segments,
  names,
  withSpeakers,
  playingId,
  ...rest
}: LinesProps & { segments: TranscriptSegment[]; names: SpeakerNames; withSpeakers: boolean }) {
  // useMemo keeps the same blocks until the lines or names change, so that memo
  // can skip them.
  const blocks = useMemo(
    () => (withSpeakers ? speakerBlocks({ segments, speakerNames: names }) : []),
    [segments, names, withSpeakers],
  );
  const people = useMemo(
    () =>
      [...new Set(segments.map((s) => person(s.speaker, names)))]
        .filter((p) => p !== null)
        .sort((a, b) => Number(a) - Number(b)),
    [segments, names],
  );

  if (!withSpeakers) {
    return (
      <div className="transcript-list">
        <Lines segments={segments} playingId={playingId} {...rest} />
      </div>
    );
  }
  return (
    <div className="transcript-blocks">
      {blocks.map((block) => (
        <Block
          key={block.segments[0].id}
          block={block}
          names={names}
          people={people}
          // Only the block with the playing line has to know which one it is.
          playingId={block.segments.some((s) => s.id === playingId) ? playingId : null}
          {...rest}
        />
      ))}
    </div>
  );
});
