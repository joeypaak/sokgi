import { t } from '../i18n';
import { LiveWaveform } from './LiveWaveform';
import { platform } from '../platform';
import { Menu } from '@base-ui/react/menu';
import { Slider } from '@base-ui/react/slider';
import type { ReactNode } from 'react';
import clsx from 'clsx';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Mic,
  Pause,
  Play,
  Square,
} from 'lucide-react';
import { Tooltip } from './ui/Tooltip';
import { usePopup } from '../lib/popups';
import {
  AUDIO_SOURCE_LABELS,
  formatTimestamp,
  getModelLabel,
  type AudioSource,
  type LocalModel,
  type ModelInfo,
} from '@sokgi/shared/session';

/** What to record: the microphone, the computer's sound, or both. */
function AudioSourceMenu({
  audioSource,
  onChange,
}: {
  audioSource: AudioSource;
  onChange: (source: AudioSource) => void;
}) {
  const [open, setOpen] = usePopup();

  return (
    <Menu.Root open={open} onOpenChange={(next) => setOpen(next)} modal={false}>
      <Menu.Trigger className="dock-pill-btn dock-source-btn">
        <Mic size={14} strokeWidth={1.7} />
        <span>{t(AUDIO_SOURCE_LABELS[audioSource])}</span>
        <ChevronDown size={13} strokeWidth={1.7} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="top" align="start" sideOffset={8} className="ui-positioner">
          <Menu.Popup className="ui-popup" style={{ minWidth: 192 }}>
            {platform.audioSources.map((key) => (
              <Menu.Item
                key={key}
                className="ui-menu-item"
                onClick={() => onChange(key)}
              >
                <span>{t(AUDIO_SOURCE_LABELS[key])}</span>
                {audioSource === key && (
                  <Check size={13} strokeWidth={1.9} className="ui-check" />
                )}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

interface BottomDockProps {
  isImportSession?: boolean;
  isRecordingThisSession: boolean;
  recordingSessionTitle: string | null;
  recordingElapsedSec: number;
  recordingLevel: number;
  audioSource: AudioSource;
  model: LocalModel;
  models: ModelInfo[];
  /** The gear button with the session's settings. */
  settings: ReactNode;
  hasInstalledModel: boolean;
  hasSavedAudio: boolean;
  isPlaying: boolean;
  currentTime: number;
  audioDuration: number;
  playbackRate: number;
  onTogglePlay: () => void;
  onSeek: (sec: number) => void;
  onCyclePlaybackRate: () => void;
  onChangeAudioSource: (source: AudioSource) => void;
  onOpenSessionSettings: () => void;
  onOpenModelsSettings: () => void;
  onJumpToRecordingSession: () => void;
  onToggleRecord: () => void;
}

export function BottomDock({
  isImportSession = false,
  isRecordingThisSession,
  recordingSessionTitle,
  recordingElapsedSec,
  recordingLevel: _recordingLevel,
  audioSource,
  model,
  models,
  settings,
  hasInstalledModel,
  hasSavedAudio,
  isPlaying,
  currentTime,
  audioDuration,
  playbackRate,
  onTogglePlay,
  onSeek,
  onCyclePlaybackRate,
  onChangeAudioSource,
  onOpenSessionSettings,
  onOpenModelsSettings,
  onJumpToRecordingSession,
  onToggleRecord,
}: BottomDockProps) {
  const recordingOtherSession = !isRecordingThisSession && Boolean(recordingSessionTitle);
  const maxDur = Math.max(1, audioDuration);

  return (
    <div className="dock-wrap">
      <div className="dock" role="region" aria-label={t('Recording and playback controls')}>
        {recordingOtherSession ? (
          <>
            <div className="dock-left">
              <span className="wave-bars" aria-hidden="true">
                <span className="wave-bar" />
                <span className="wave-bar" />
                <span className="wave-bar" />
              </span>
              <span className="dock-status dock-status--text">
                <span className="dock-recording-label">Recording in </span>
                <strong>{recordingSessionTitle}</strong>
              </span>
              <span className="dock-timer">
                {formatTimestamp(recordingElapsedSec)}
              </span>
            </div>
            <div className="dock-right">
              {settings}
              <button
                type="button"
                className="dock-pill-btn dock-action-btn"
                onClick={onJumpToRecordingSession}
              >
                <span>{t('Open')}</span>
                <ArrowUpRight size={13} strokeWidth={1.7} />
              </button>
              <Tooltip label={t('Stop recording (⌘⇧R)')} side="top">
                <button
                  type="button"
                  className="dock-record-btn is-recording"
                  onClick={onToggleRecord}
                >
                  <Square size={11} fill="currentColor" strokeWidth={0} />
                  <span>{t('Stop')}</span>
                </button>
              </Tooltip>
            </div>
          </>
        ) : !isRecordingThisSession && hasSavedAudio ? (
          <>
            <div className="dock-left dock-player">
              <Tooltip label={isPlaying ? t('Pause (Space)') : t('Play (Space)')} side="top">
                <button
                  type="button"
                  className="icon-btn dock-play-btn"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? t('Pause audio') : t('Play audio')}
                >
                  {isPlaying ? (
                    <Pause size={15} fill="currentColor" strokeWidth={0} />
                  ) : (
                    <Play size={15} fill="currentColor" strokeWidth={0} />
                  )}
                </button>
              </Tooltip>
              <span className="dock-timer">{formatTimestamp(currentTime)}</span>

              <Slider.Root
                className="ui-slider"
                min={0}
                max={maxDur}
                step={0.1}
                value={Math.min(currentTime, maxDur)}
                onValueChange={(val) => {
                  const next = Array.isArray(val) ? val[0] : val;
                  onSeek(next);
                onValueCommitted={(_, { reason }) => {
                  // After a click or a drag, the bar would keep the keyboard, and
                  // the arrow keys would move it by 0.1 s instead of 5 s.
                  if (reason !== 'track-press' && reason !== 'drag') return;
                  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
                }}
                }}
                aria-label={t('Seek audio playback')}
              >
                <Slider.Control className="ui-slider-control">
                  <Slider.Track className="ui-slider-track">
                    <Slider.Indicator className="ui-slider-indicator" />
                    <Slider.Thumb className="ui-slider-thumb" />
                  </Slider.Track>
                </Slider.Control>
              </Slider.Root>

              <span className="dock-timer dock-timer--muted">
                {formatTimestamp(audioDuration)}
              </span>
              <button
                type="button"
                className="dock-pill-btn dock-speed-btn"
                onClick={onCyclePlaybackRate}
                title={t('Playback speed')}
              >
                {playbackRate}x
              </button>
            </div>

            <div className="dock-right">
              {settings}
              {!isImportSession && (
                <Tooltip label={t('Continue recording (⌘⇧R)')} side="top">
                  <button
                    type="button"
                    className="dock-record-btn"
                    onClick={onToggleRecord}
                  >
                    <span className="record-dot-static" />
                    <span>{t('Record')}</span>
                  </button>
                </Tooltip>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="dock-left">
              <AudioSourceMenu audioSource={audioSource} onChange={onChangeAudioSource} />

              <span
                className={clsx(
                  'dock-divider',
                  !isRecordingThisSession && hasInstalledModel && 'dock-ready-divider',
                )}
                aria-hidden="true"
              />

              {isRecordingThisSession ? (
                <div className="dock-status dock-status--recording">
                  <LiveWaveform />
                  <span className="dock-timer">
                    {formatTimestamp(recordingElapsedSec)}
                  </span>
                </div>
              ) : hasInstalledModel ? (
                <span className="dock-status dock-status--ready">{t('On-device ready')}</span>
              ) : (
                <button
                  type="button"
                  className="dock-pill-btn dock-action-btn"
                  style={{ color: 'var(--accent-frost)' }}
                  onClick={onOpenModelsSettings}
                >
                  {t('Download model')}
                </button>
              )}
            </div>

            <div className="dock-right">
              <button
                type="button"
                className="dock-pill-btn dock-model-btn"
                onClick={onOpenSessionSettings}
                title={t('Change local model')}
              >
                <span>{getModelLabel(model, models)}</span>
              </button>
              {settings}

              <Tooltip
                label={isRecordingThisSession ? t('Stop recording (⌘⇧R)') : t('Start recording (⌘⇧R)')}
                side="top"
              >
                <button
                  type="button"
                  className={clsx(
                    'dock-record-btn',
                    isRecordingThisSession && 'is-recording',
                  )}
                  onClick={onToggleRecord}
                >
                  {isRecordingThisSession ? (
                    <>
                      <Square size={11} fill="currentColor" strokeWidth={0} />
                      <span>{t('Stop')}</span>
                    </>
                  ) : (
                    <>
                      <span className="record-dot-static" />
                      <span>{t('Record')}</span>
                    </>
                  )}
                </button>
              </Tooltip>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
