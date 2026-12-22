import clsx from 'clsx';
import { AudioLines, FileAudio } from 'lucide-react';
import type { AppMode } from '../domain/session';
import { t } from '../i18n';
import { SlidingPill } from './ui/SlidingPill';
import { Tooltip } from './ui/Tooltip';

interface ModeSwitchProps {
  mode: AppMode;
  onChangeMode: (mode: AppMode) => void;
  /** The small one in the top bar, on Windows. */
  small?: boolean;
  hidden?: boolean;
}

/** Live transcribe | Import audio */
export function ModeSwitch({ mode, onChangeMode, small, hidden }: ModeSwitchProps) {
  const option = (value: AppMode, label: string, Icon: typeof AudioLines) => (
    <Tooltip label={label}>
      <button
        type="button"
        role="tab"
        aria-selected={mode === value}
        className={clsx('mode-toggle-btn', mode === value && 'is-active')}
        onClick={() => onChangeMode(value)}
      >
        <Icon size={small ? 16 : 14} strokeWidth={small ? 1.65 : 1.75} />
      </button>
    </Tooltip>
  );

  return (
    <div
      className={clsx('mode-toggle', small && 'mode-toggle--small')}
      role="tablist"
      aria-label={t('Transcription mode')}
      inert={hidden}
    >
      <SlidingPill />
      {option('live', t('Live transcribe (⌘1)'), AudioLines)}
      {option('import', t('Import audio files (⌘2)'), FileAudio)}
    </div>
  );
}
