import { useState } from 'react';
import clsx from 'clsx';
import type { AudioSource, DownloadProgress, ModelInfo, Session } from '../domain/session';
import { resolveLocale, t } from '../i18n';
import { ModelPage, OFFERED, SoundPage, TryPage, WelcomePage } from './OnboardingPages';
import type { RecordingChange } from './RecordButton';

const STEPS = ['welcome', 'model', 'sound', 'try'] as const;
type OnboardingStep = (typeof STEPS)[number];

interface OnboardingProps {
  uiLanguage: string;
  onChangeUiLanguage: (language: string) => void;
  models: ModelInfo[];
  defaultModel: string;
  downloads: Record<string, DownloadProgress>;
  /** Makes it the model for new sessions, and downloads it if needed. */
  onChooseModel: (modelId: string) => void;
  audioSource: AudioSource;
  onChangeAudioSource: (source: AudioSource) => void;
  /** The session of the first recording, or null before it. */
  session: Session | null;
  liveText: string;
  isRecording: boolean;
  recordingChange: RecordingChange | null;
  onToggleRecording: () => void;
  onDone: () => void;
}

/** What Sokgi shows when it is opened for the first time: four short steps. */
export function Onboarding({
  uiLanguage,
  onChangeUiLanguage,
  models,
  defaultModel,
  downloads,
  onChooseModel,
  audioSource,
  onChangeAudioSource,
  session,
  liveText,
  isRecording,
  recordingChange,
  onToggleRecording,
  onDone,
}: OnboardingProps) {
  const [step, setStep] = useState<OnboardingStep>('welcome');
  // Someone who opens this again may use another model. Keep it.
  const isMine = (m: ModelInfo) => m.id === defaultModel && m.installed;
  const [picked, setModelId] = useState<string | null>(null);
  const at = STEPS.indexOf(step);
  const go = (to: number) => setStep(STEPS[to]);

  const locale = resolveLocale(uiLanguage);
  const offered = models.filter((m) =>
    m.id in OFFERED || m.id === `tinyasr-${locale}` || m.id === `apple-speech-${locale}` || isMine(m));
  const nano = 'cohere-transcribe-2-nano';
  const light = offered.find((m) => m.id === `tinyasr-${locale}`);
  const starter = light && models.find((m) => m.id === nano)?.caution ? light.id : nano;
  const modelId = offered.find((m) => m.id === picked)?.id ?? models.find(isMine)?.id ??
    (defaultModel in OFFERED ? defaultModel : starter);
  const chosen = models.find((m) => m.id === modelId);
  const download = downloads[modelId];
  const downloading = !chosen?.installed && download?.status === 'downloading';
  const lines = session?.segments ?? [];
  const hasRecorded = lines.length > 0 && !isRecording;

  return (
    <div className="onboarding">
      <div className="onboarding-bar" />
      <main className="onboarding-column">
        <div className="onboarding-steps" aria-label={t('Step {n} of {count}', { n: at + 1, count: STEPS.length })}>
          {STEPS.map((s, i) => (
            <span key={s} className={clsx('onboarding-step', i <= at && 'is-done')} />
          ))}
        </div>

        <div key={step} className="onboarding-page">
          {step === 'welcome' && <WelcomePage language={uiLanguage} onChange={onChangeUiLanguage} />}
          {step === 'model' && <ModelPage models={offered} modelId={modelId} onChange={setModelId} />}
          {step === 'sound' && <SoundPage source={audioSource} onChange={onChangeAudioSource} />}
          {step === 'try' && (
            <TryPage
              lines={lines}
              liveText={liveText}
              hasRecorded={hasRecorded}
              isRecording={isRecording}
              recordingChange={recordingChange}
              onToggleRecording={onToggleRecording}
              hasModel={chosen?.installed ?? false}
              downloading={downloading}
              onDownloadModel={() => onChooseModel(modelId)}
            />
          )}
        </div>

        <footer className="onboarding-footer">
          <div className="onboarding-download" aria-live="polite">
            {downloading && step !== 'model' && (
              <>
                <span>
                  {t('Downloading {model}', { model: chosen!.name })}{!chosen?.system && ` · ${Math.round(download.percent)}%`}
                </span>
                {!chosen?.system && <div className="import-progress-bar">
                  <div className="import-progress-fill" style={{ width: `${download.percent}%` }} />
                </div>}
              </>
            )}
          </div>
          <div className="onboarding-buttons">
            {at > 0 && !hasRecorded && (
              <button type="button" className="dock-pill-btn" disabled={isRecording} onClick={() => go(at - 1)}>
                {t('Back')}
              </button>
            )}
            <span className="onboarding-space" />
            {!hasRecorded && (
              <button type="button" className="dock-pill-btn" disabled={isRecording} onClick={onDone}>
                {t(step === 'try' ? 'Later' : 'Skip')}
              </button>
            )}
            {step === 'model' ? (
              <button
                type="button"
                className="primary-btn"
                onClick={() => {
                  onChooseModel(modelId);
                  go(at + 1);
                }}
              >
                {t(chosen?.installed || downloading ? 'Continue' : 'Download and continue')}
              </button>
            ) : step !== 'try' ? (
              <button type="button" className="primary-btn" onClick={() => go(at + 1)}>
                {t('Continue')}
              </button>
            ) : (
              hasRecorded && (
                <button type="button" className="primary-btn" onClick={onDone}>
                  {t('Open the recording')}
                </button>
              )
            )}
          </div>
        </footer>
      </main>
    </div>
  );
}
