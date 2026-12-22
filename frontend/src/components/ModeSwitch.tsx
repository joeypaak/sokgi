import clsx from 'clsx';
import { AudioLines, FileAudio } from 'lucide-react';
import type { AppMode } from '../domain/session';
import { t } from '../i18n';
import { SlidingPill } from './ui/SlidingPill';
import { Tooltip } from './ui/Tooltip';

interface ModeSwitchProps {
  mode: AppMode;
  onChangeMode: (mode: AppMode) => void;
  hidden?: boolean;
}

/**
 * Live transcribe | Import audio. It is in the sidebar, next to "New Session",
 * and on Windows in the top bar.
 */
export function ModeSwitch({ mode, onChangeMode, hidden }: ModeSwitchProps) {
  const option = (value: AppMode, label: string, Icon: typeof AudioLines) => (
    <Tooltip label={label}>
      <button
        type="button"
        role="tab"
        aria-selected={mode === value}
        className={clsx('mode-toggle-btn', mode === value && 'is-active')}
        onClick={() => onChangeMode(value)}
      >
        <Icon size={16} strokeWidth={1.65} />
      </button>
    </Tooltip>
  );

  return (
    <div
      className="mode-toggle"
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
