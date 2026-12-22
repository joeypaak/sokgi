import { t } from '../i18n';
import { platform } from '../platform';
import { useState } from 'react';
import { Popover } from '@base-ui/react/popover';
import { Select } from '@base-ui/react/select';
import clsx from 'clsx';
import { Check, ChevronDown, RotateCcw, Settings } from 'lucide-react';
import { SlidingPill } from './ui/SlidingPill';
import { ModePicker } from './ModePicker';
import { Tooltip } from './ui/Tooltip';
import { usePopup } from '../lib/popups';
import {
  AUDIO_SOURCE_LABELS,
  LANGUAGE_OPTIONS,
  getModelLabel,
  supportsCleanMode,
  transcribes,
  type AudioSource,
  type LocalModel,
  type ModelInfo,
  type Session,
  type TranscriptMode,
} from '@sokgi/shared/session';

/** What the panel can change. The Import screen has these without a session. */
export interface TranscribeOptions {
  model: LocalModel;
  language: string;
  transcriptMode: TranscriptMode;
  conversation: boolean;
}

interface SessionSettingsProps {
  /** The current values: a session, or the options for the next import. */
  options: TranscribeOptions;
  onChange: (patch: Partial<TranscribeOptions & { audioSource: AudioSource }>) => void;
  /** null on the Import screen, before there is a session. */
  session: Session | null;
  models: ModelInfo[];
  /** What is happening with the speakers right now, if anything. */
  speakerStatus?: string | null;
  isRetranscribing?: boolean;
  onRetranscribe?: () => void;
  /** Which side of the button the panel opens on. */
  side?: 'top' | 'bottom';
}

/** The gear button and its panel: model, language, style and audio input. */
export function SessionSettings({
  options,
  onChange,
  session,
  models,
  speakerStatus = null,
  isRetranscribing = false,
  onRetranscribe,
  side = 'bottom',
}: SessionSettingsProps) {
  const [confirming, setConfirming] = useState(false);
  const [open, setOpen] = usePopup({
    id: 'sessionSettings',
    onClose: () => setConfirming(false),
  });
  const label = session ? t('Session settings') : t('Import settings');

  const retranscribe = () => {
    onRetranscribe?.();
    setOpen(false);
  };

  return (
    <Popover.Root open={open} onOpenChange={(next) => setOpen(next)}>
      <Tooltip label={label} side={side}>
        <Popover.Trigger className={clsx('icon-btn', open && 'is-active')} aria-label={label}>
          <Settings size={15} strokeWidth={1.65} />
        </Popover.Trigger>
      </Tooltip>
      <Popover.Portal>
        <Popover.Positioner
          side={side}
          align="end"
          // In the dock, clear the dock's own edge too.
          sideOffset={side === 'top' ? 18 : 6}
          className="ui-positioner"
        >
          <Popover.Popup className="ui-popup" style={{ minWidth: 264 }}>
            <div className="popover-field">
              <span className="popover-label">{t('Mode')}</span>
              <ModePicker
                conversation={options.conversation}
                onChange={(conversation) => onChange({ conversation })}
              />
              {speakerStatus && <span className="popover-status">{speakerStatus}</span>}
            </div>

            <DropdownField
              label={t('Local model')}
              value={options.model}
              valueText={getModelLabel(options.model, models)}
              choices={models
                .filter(transcribes)
                .map((m) => ({
                  value: m.id,
                  text: m.installed ? m.name : t('{name} (not downloaded)', { name: m.name }),
                }))}
              onChange={(model) => onChange({ model })}
            />

            <DropdownField
              label={t('Language')}
              value={options.language}
              valueText={t(options.language)}
              choices={LANGUAGE_OPTIONS.map((lang) => ({ value: lang, text: t(lang) }))}
              onChange={(language) => onChange({ language })}
            />

            {supportsCleanMode(options.model, models) && (
              <div className="popover-field">
                <span className="popover-label">{t('Transcript style')}</span>
                <div className="segmented-control" style={{ width: '100%' }}>
                  <SlidingPill />
                  {(['clean', 'verbatim'] as TranscriptMode[]).map((style) => (
                    <button
                      key={style}
                      type="button"
                      style={{ flex: 1 }}
                      className={clsx(
                        'segmented-option',
                        options.transcriptMode === style && 'is-active',
                      )}
                      onClick={() => onChange({ transcriptMode: style })}
                    >
                      {t(style === 'clean' ? 'Clean' : 'Verbatim')}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {session && session.kind !== 'import' && (
              <DropdownField
                label={t('Audio input')}
                value={session.audioSource}
                valueText={t(AUDIO_SOURCE_LABELS[session.audioSource])}
                choices={platform.audioSources.map((key) => ({
                  value: key,
                  text: t(AUDIO_SOURCE_LABELS[key]),
                }))}
                onChange={(audioSource) => onChange({ audioSource })}
              />
            )}

            {session?.audioPath && (
              <>
                <div className="popover-sep" />
                {confirming ? (
                  <div className="popover-field">
                    <span className="popover-label">{t('Replace current transcript?')}</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="primary-btn"
                        style={{ height: 28, fontSize: 12, flex: 1, justifyContent: 'center' }}
                        disabled={isRetranscribing}
                        onClick={retranscribe}
                      >
                        {t('Confirm')}
                      </button>
                      <button
                        type="button"
                        className="dock-pill-btn"
                        style={{ height: 28 }}
                        onClick={() => setConfirming(false)}
                      >
                        {t('Cancel')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="ui-menu-item"
                    disabled={isRetranscribing}
                    // Only ask first when there is a transcript to lose.
                    onClick={() =>
                      session.segments.length > 0 ? setConfirming(true) : retranscribe()
                    }
                  >
                    <RotateCcw size={14} strokeWidth={1.65} />
                    <span>
                      {isRetranscribing ? t('Re-transcribing...') : t('Re-transcribe audio')}
                    </span>
                  </button>
                )}
              </>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

interface DropdownFieldProps<T extends string> {
  label: string;
  value: T;
  valueText: string;
  choices: { value: T; text: string }[];
  onChange: (value: T) => void;
}

/** A label with a dropdown under it. */
function DropdownField<T extends string>({
  label,
  value,
  valueText,
  choices,
  onChange,
}: DropdownFieldProps<T>) {
  const [open, setOpen] = usePopup({ layer: 'list' });

  return (
    <div className="popover-field">
      <span className="popover-label">{label}</span>
      <Select.Root
        open={open}
        onOpenChange={(next) => setOpen(next)}
        modal={false}
        value={value}
        onValueChange={(next) => {
          if (next) onChange(next as T);
        }}
      >
        <Select.Trigger className="ui-select-trigger">
          <Select.Value>{valueText}</Select.Value>
          <Select.Icon>
            <ChevronDown size={13} strokeWidth={1.7} />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner
            alignItemWithTrigger={false}
            sideOffset={4}
            className="ui-positioner"
          >
            <Select.Popup className="ui-popup ui-select-popup">
              {choices.map((choice) => (
                <Select.Item key={choice.value} value={choice.value} className="ui-menu-item">
                  <Select.ItemText>{choice.text}</Select.ItemText>
                  <Select.ItemIndicator className="ui-check">
                    <Check size={13} strokeWidth={1.9} />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}
