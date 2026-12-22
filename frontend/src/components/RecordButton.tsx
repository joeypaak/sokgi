import { useLayoutEffect, useRef } from 'react';
import clsx from 'clsx';
import { Square } from 'lucide-react';
import { t } from '../i18n';
import { reducedMotion } from '../lib/motion';
import { Tooltip } from './ui/Tooltip';

/**
 * Starting loads the model and opens the microphone; stopping writes the last
 * words and saves the audio. Both can take a moment.
 */
export type RecordingChange = 'starting' | 'stopping';

interface RecordButtonProps {
  isRecording: boolean;
  /** What is going on right now, or null. */
  change: RecordingChange | null;
  /** What a click does, shown when the mouse rests on the button. */
  hint: string;
  onClick: () => void;
}

export function RecordButton({ isRecording, change, hint, onClick }: RecordButtonProps) {
  const red = change ? change === 'stopping' : isRecording;
  const label =
    change === 'starting'
      ? t('Starting…')
      : change === 'stopping'
        ? t('Stopping…')
        : t(isRecording ? 'Stop' : 'Record');

  // The labels have different lengths. Glide to the new width, so that the
  // things next to the button don't jump.
  const button = useRef<HTMLButtonElement>(null);
  const width = useRef(0);
  const glide = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    const el = button.current!;
    const from = glide.current?.playState === 'running' ? el.offsetWidth : width.current;
    glide.current?.cancel();
    width.current = el.offsetWidth;
    if (!from || from === width.current || reducedMotion()) return;
    glide.current = el.animate(
      { width: [`${from}px`, `${width.current}px`] },
      { duration: 240, easing: 'cubic-bezier(0.3, 0.8, 0.4, 1)' },
    );
  }, [label]);

  return (
    <Tooltip label={hint} side="top">
      <button
        ref={button}
        type="button"
        className={clsx('dock-record-btn', red && 'is-recording', change && 'is-changing')}
        aria-disabled={change !== null}
        onClick={onClick}
      >
        {change ? (
          <span className="spinner" aria-hidden="true" />
        ) : red ? (
          <Square size={11} fill="currentColor" strokeWidth={0} />
        ) : (
          <span className="record-dot-static" />
        )}
        <span aria-live="polite">{label}</span>
      </button>
    </Tooltip>
  );
}
