import { currentLocale, t } from '../i18n';
import { modelRows } from '../domain/models';
import { modelChoice, ModelGuideLink } from './ModelChoice';
import { useState, type ReactNode } from 'react';
import { Popover } from '@base-ui/react/popover';
import clsx from 'clsx';
import { RotateCcw, Settings } from 'lucide-react';
import { Dropdown, type DropdownProps } from './ui/Dropdown';
import { SlidingPill } from './ui/SlidingPill';
import { ModePicker } from './ModePicker';
import { Tooltip } from './ui/Tooltip';
import { usePopup } from '../lib/popups';
import {
  AUDIO_SOURCE_LABELS,
  AUDIO_SOURCES,
  LANGUAGE_OPTIONS,
  MODEL_CAUTION,
  getModelLabel,
  supportsCleanMode,
  type AudioSource,
  type ModelInfo,
  type Session,
  type TranscribeOptions,
  type TranscriptMode,
} from '../domain/session';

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
  const rows = modelRows(models, currentLocale(), options.language, options.model);
  const selected = rows.find((m) => m.id === options.model);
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
              action={<ModelGuideLink />}
              value={options.model}
              valueText={getModelLabel(options.model, rows)}
              choices={rows.map((m) => modelChoice(m))}
              onChange={(model) => {
                const language = models.find((m) => m.id === model)?.language;
                onChange(language ? { model, language } : { model });
              }}
            />

            {selected?.caution && (
              <div className="popover-field" role="status" style={{ maxWidth: 248 }}>{t(MODEL_CAUTION)}</div>
            )}

            {selected?.packs ? <DropdownField
              label={t('Language')}
              value={selected.id}
              choices={selected.packs.map((p) => ({ value: p.id, text: t(p.language!) }))}
              onChange={(model) => {
                const pack = selected.packs?.find((p) => p.id === model);
                if (pack) onChange({ model, language: pack.language });
              }}
            /> : <DropdownField
              label={t('Language')}
              value={options.language}
              valueText={t(options.language)}
              choices={LANGUAGE_OPTIONS.map((lang) => ({ value: lang, text: t(lang) }))}
              onChange={(language) => onChange({ language })}
            />}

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
                choices={AUDIO_SOURCES.map((key) => ({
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

type DropdownFieldProps<T extends string> = DropdownProps<T> & {
  label: string;
  action?: ReactNode;
};

/** A label with a dropdown under it. */
function DropdownField<T extends string>({ label, action, ...dropdown }: DropdownFieldProps<T>) {
  return (
    <div className="popover-field">
      {action ? (
        <div className="popover-label-row">
          <span className="popover-label">{label}</span>
          {action}
        </div>
      ) : (
        <span className="popover-label">{label}</span>
      )}
      <Dropdown label={label} {...dropdown} />
    </div>
  );
}
