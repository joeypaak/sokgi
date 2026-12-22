import { t } from '../i18n';
import clsx from 'clsx';
import { SlidingPill } from './ui/SlidingPill';

interface ModePickerProps {
  conversation: boolean;
  onChange: (conversation: boolean) => void;
}

/** Transcription shows only the text. Conversation also shows who says what. */
export function ModePicker({ conversation, onChange }: ModePickerProps) {
  return (
    <div className="segmented-control">
      <SlidingPill />
      {[false, true].map((mode) => (
        <button
          key={String(mode)}
          type="button"
          style={{ flex: 1 }}
          aria-pressed={conversation === mode}
          className={clsx('segmented-option', conversation === mode && 'is-active')}
          onClick={() => {
            if (mode !== conversation) onChange(mode);
          }}
        >
          {mode ? t('Conversation') : t('Transcription')}
        </button>
      ))}
    </div>
  );
}
