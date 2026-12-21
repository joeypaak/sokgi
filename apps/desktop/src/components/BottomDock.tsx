import { platform } from '../platform';
import { Menu } from '@base-ui/react/menu';
import { Slider } from '@base-ui/react/slider';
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
import {
  AUDIO_SOURCE_LABELS,
  formatTimestamp,
  getModelLabel,
  type AudioSource,
  type LocalModel,
  type ModelInfo,
} from '@sokgi/shared/session';

interface BottomDockProps {
  isImportSession?: boolean;
  isRecordingThisSession: boolean;
  recordingSessionTitle: string | null;
  recordingElapsedSec: number;
  recordingLevel: number;
  audioSource: AudioSource;
  model: LocalModel;
  models: ModelInfo[];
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
  recordingLevel,
  audioSource,
  model,
  models,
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
      <div className="dock" role="region" aria-label="Recording and playback controls">
        {recordingOtherSession ? (
          <>
            <div className="dock-left">
              <span className="wave-bars" aria-hidden="true">
                <span className="wave-bar" />
                <span className="wave-bar" />
                <span className="wave-bar" />
              </span>
              <span className="dock-status dock-status--text">
                Recording in <strong>{recordingSessionTitle}</strong>
              </span>
              <span className="dock-timer">
                {formatTimestamp(recordingElapsedSec)}
              </span>
            </div>
            <div className="dock-right">
              <button
                type="button"
                className="dock-pill-btn dock-action-btn"
                onClick={onJumpToRecordingSession}
              >
                <span>Open</span>
                <ArrowUpRight size={13} strokeWidth={1.7} />
              </button>
              <Tooltip label="Stop recording (⌘⇧R)" side="top">
                <button
                  type="button"
                  className="dock-record-btn is-recording"
                  onClick={onToggleRecord}
                >
                  <Square size={11} fill="currentColor" strokeWidth={0} />
                  <span>Stop</span>
                </button>
              </Tooltip>
            </div>
          </>
        ) : !isRecordingThisSession && hasSavedAudio ? (
          <>
            <div className="dock-left dock-player">
              <Tooltip label={isPlaying ? 'Pause (Space)' : 'Play (Space)'} side="top">
                <button
                  type="button"
                  className="icon-btn dock-play-btn"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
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
                }}
                aria-label="Seek audio playback"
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
                title="Playback speed"
              >
                {playbackRate}x
              </button>
            </div>

            {!isImportSession && (
              <div className="dock-right">
                <Tooltip label="Continue recording (⌘⇧R)" side="top">
                  <button
                    type="button"
                    className="dock-record-btn"
                    onClick={onToggleRecord}
                  >
                    <span className="record-dot-static" />
                    <span>Record</span>
                  </button>
                </Tooltip>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="dock-left">
              <Menu.Root>
                <Menu.Trigger className="dock-pill-btn dock-source-btn">
                  <Mic size={14} strokeWidth={1.7} />
                  <span>{AUDIO_SOURCE_LABELS[audioSource]}</span>
                  <ChevronDown size={13} strokeWidth={1.7} />
                </Menu.Trigger>
                <Menu.Portal>
                  <Menu.Positioner side="top" align="start" sideOffset={8} className="ui-positioner">
                    <Menu.Popup className="ui-popup" style={{ minWidth: 192 }}>
                      {platform.audioSources.map((key) => (
                        <Menu.Item
                          key={key}
                          className="ui-menu-item"
                          onClick={() => onChangeAudioSource(key)}
                        >
                          <span>{AUDIO_SOURCE_LABELS[key]}</span>
                          {audioSource === key && (
                            <Check size={13} strokeWidth={1.9} className="ui-check" />
                          )}
                        </Menu.Item>
                      ))}
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>

              <span
                className={clsx(
                  'dock-divider',
                  !isRecordingThisSession && hasInstalledModel && 'dock-ready-divider',
                )}
                aria-hidden="true"
              />

              {isRecordingThisSession ? (
                <div className="dock-status dock-status--recording">
                  <span
                    className="wave-bars"
                    aria-hidden="true"
                    style={{
                      opacity: 0.65 + Math.min(0.35, recordingLevel * 0.35),
                    }}
                  >
                    <span className="wave-bar" />
                    <span className="wave-bar" />
                    <span className="wave-bar" />
                    <span className="wave-bar" />
                    <span className="wave-bar" />
                  </span>
                  <span className="dock-timer">
                    {formatTimestamp(recordingElapsedSec)}
                  </span>
                </div>
              ) : hasInstalledModel ? (
                <span className="dock-status dock-status--ready">On-device ready</span>
              ) : (
                <button
                  type="button"
                  className="dock-pill-btn dock-action-btn"
                  style={{ color: 'var(--accent-frost)' }}
                  onClick={onOpenModelsSettings}
                >
                  Download model
                </button>
              )}
            </div>

            <div className="dock-right">
              <button
                type="button"
                className="dock-pill-btn dock-model-btn"
                onClick={onOpenSessionSettings}
                title="Change local model"
              >
                <span>{getModelLabel(model, models)}</span>
              </button>

              <Tooltip
                label={isRecordingThisSession ? 'Stop recording (⌘⇧R)' : 'Start recording (⌘⇧R)'}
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
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <span className="record-dot-static" />
                      <span>Record</span>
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
