import { useEffect, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { Check, Laptop, Layers2, Mic } from 'lucide-react';
import { useSoundCheck } from '../hooks/useOnboarding';
import { LOCALES, resolveLocale, t } from '../i18n';
import {
  AUDIO_SOURCE_LABELS,
  AUDIO_SOURCES,
  formatBytes,
  type AudioSource,
  type DownloadProgress,
  type ModelInfo,
  type Session,
} from '../domain/session';
import { hasKorean } from '../lib/korean';
import { reducedMotion } from '../lib/motion';
import { isWindows, platform } from '../platform';
import { LiveWaveform } from './LiveWaveform';
import { LiveCursor, LiveWords } from './LiveWords';
import { RecordButton, type RecordingChange } from './RecordButton';
import { Dropdown } from './ui/Dropdown';

const STEPS = ['welcome', 'model', 'sound', 'try'] as const;
type OnboardingStep = (typeof STEPS)[number];

/** The models to choose from here, in plain words. Settings has all of them. */
const OFFERED: Record<string, string> = {
  'cohere-transcribe-2-nano': 'Quick on every computer. Korean and English.',
  'cohere-transcribe-2': 'More accurate and for more languages, but slower.',
};

const SOURCE_ICONS = { mic: Mic, system: Laptop, both: Layers2 };

const SOURCE_HINTS: Record<AudioSource, string> = {
  mic: 'For lectures, talks and your own voice',
  system: 'For videos and online lectures',
  both: 'For calls: you and the others',
};

/** A sentence that writes itself, like the ones in a recording. */
function SampleLine({ text }: { text: string }) {
  const words = text.split(' ');
  const [count, setCount] = useState(reducedMotion() ? words.length : 0);
  const done = count >= words.length;
  useEffect(() => {
    if (done) return;
    // Speech comes in groups of words, not at an even pace.
    const timer = setTimeout(() => setCount(count + 1 + (count % 3 === 1 ? 1 : 0)), count === 0 ? 700 : 420);
    return () => clearTimeout(timer);
  }, [count, done]);
  const shown = words.slice(0, count).join(' ');

  return (
    <div className="transcript-row transcript-live-row no-timestamps">
      <p className={clsx('transcript-text transcript-live-text', done && 'is-written', hasKorean(text) && 'whole-words')}>
        <LiveWords text={shown} />
        {!done && <LiveCursor position={shown} />}
      </p>
    </div>
  );
}

/** The transcript in the onboarding. */
function Sheet({ children }: { children: ReactNode }) {
  return (
    <div className="onboarding-sheet">
      <div className="transcript-column has-lines" style={{ '--transcript-size': 15.5 } as React.CSSProperties}>
        {children}
      </div>
    </div>
  );
}

/** Rows of which one is chosen. */
function Choices<T extends string>({
  label,
  value,
  onChange,
  choices,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  choices: { value: T; title: ReactNode; text: string; icon?: ReactNode; side?: ReactNode }[];
}) {
  return (
    <div className="onboarding-choices" role="radiogroup" aria-label={label}>
      {choices.map((c) => (
        <button
          key={c.value}
          type="button"
          role="radio"
          aria-checked={value === c.value}
          className="onboarding-choice"
          onClick={() => onChange(c.value)}
        >
          {c.icon}
          <span className="onboarding-choice-words">
            <span className="onboarding-choice-title">{c.title}</span>
            <span className="onboarding-choice-text">{c.text}</span>
          </span>
          {c.side && <span className="onboarding-choice-side">{c.side}</span>}
          <span className="onboarding-choice-check" aria-hidden="true">
            {value === c.value && <Check size={14} strokeWidth={2} />}
          </span>
        </button>
      ))}
    </div>
  );
}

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
  const soundCheck = useSoundCheck();
  // Someone who opens this again may use another model. Keep it.
  const isMine = (m: ModelInfo) => m.id === defaultModel && m.installed;
  const [modelId, setModelId] = useState(
    models.find(isMine)?.id ?? (defaultModel in OFFERED ? defaultModel : 'cohere-transcribe-2-nano'),
  );
  const at = STEPS.indexOf(step);
  const go = (to: number) => {
    if (step === 'sound') soundCheck.stop();
    setStep(STEPS[to]);
  };

  const finish = () => {
    if (step === 'sound') soundCheck.stop();
    onDone();
  };

  const offered = models.filter((m) => m.id in OFFERED || isMine(m));
  const chosen = models.find((m) => m.id === modelId);
  const download = downloads[modelId];
  const downloading = !chosen?.installed && download?.status === 'downloading';
  const hears = soundCheck.state === 'hearing';
  const lines = session?.segments ?? [];
  const hasRecorded = lines.length > 0 && !isRecording;

  const languages = [
    { value: 'system', text: t('Same as system') },
    ...LOCALES.map((l) => ({
      value: l.id as string,
      text: l.machine ? `${l.label} (${t('machine-translated')})` : l.label,
    })),
  ];

  const pages: Record<OnboardingStep, ReactNode> = {
    welcome: (
      <>
        <h1 className="onboarding-title">{t('Welcome to Sokgi')}</h1>
        <p className="onboarding-text">
          {t('Sokgi writes down what is said, while it is being said. Your recordings and texts stay on this {device}.', { device: platform.device })}
        </p>
        <Sheet>
          <SampleLine
            key={t('Today we will look at how the heart pumps blood through the body.')}
            text={t('Today we will look at how the heart pumps blood through the body.')}
          />
        </Sheet>
        <div className="onboarding-field">
          <span className="onboarding-label">{t('App language')}</span>
          <Dropdown
            value={uiLanguage}
            valueText={languages.find((l) => l.value === uiLanguage)?.text ?? resolveLocale(uiLanguage)}
            choices={languages}
            onChange={onChangeUiLanguage}
            width={210}
            label={t('App language')}
          />
        </div>
      </>
    ),
    model: (
      <>
        <h1 className="onboarding-title">{t('Choose a speech model')}</h1>
        <p className="onboarding-text">
          {t('It turns speech into text and is downloaded once. After that, Sokgi also works without internet.')}
        </p>
        <Choices
          label={t('Choose a speech model')}
          value={modelId}
          onChange={setModelId}
          choices={offered.map((m) => ({
            value: m.id,
            title: (
              <>
                {m.name}
                {m.recommended && <span className="model-badge">{t('Recommended')}</span>}
              </>
            ),
            text: OFFERED[m.id] ? t(OFFERED[m.id]) : m.description,
            side: m.installed ? t('Installed') : m.quants[0] && formatBytes(m.quants[0].sizeBytes),
          }))}
        />
        <p className="onboarding-note">{t('You can add others later in Settings → Models.')}</p>
      </>
    ),
    sound: (
      <>
        <h1 className="onboarding-title">{t('What should Sokgi listen to?')}</h1>
        <p className="onboarding-text">{t('You can change this for each session.')}</p>
        <Choices
          label={t('What should Sokgi listen to?')}
          value={audioSource}
          onChange={(source) => {
            soundCheck.stop();
            onChangeAudioSource(source);
          }}
          choices={AUDIO_SOURCES.map((source) => {
            const Icon = SOURCE_ICONS[source];
            return {
              value: source,
              title: t(AUDIO_SOURCE_LABELS[source]),
              text: t(SOURCE_HINTS[source]),
              icon: <Icon size={17} strokeWidth={1.65} className="onboarding-choice-icon" />,
            };
          })}
        />
        <div className="onboarding-check">
          {soundCheck.state !== 'off' ? (
            <>
              <LiveWaveform className="onboarding-waveform" />
              <span className={clsx('onboarding-check-text', hears && 'is-heard')} aria-live="polite">
                {hears && <Check size={14} strokeWidth={2} />}
                {hears
                  ? t(audioSource === 'system' ? 'Sokgi hears it' : 'Sokgi hears you')
                  : audioSource === 'system'
                    ? t('Play a sound…')
                    : t('Say something…')}
              </span>
            </>
          ) : (
            <>
              <span className="onboarding-check-text">
                {t('Your {device} may ask for permission.', { device: platform.device })}
              </span>
              <button type="button" className="primary-btn" onClick={() => soundCheck.start(audioSource)}>
                {t('Check the sound')}
              </button>
            </>
          )}
        </div>
        {soundCheck.state === 'silent' && (
          <p className="onboarding-note">
            {audioSource === 'system'
              ? t('No sound yet. Play a video, for example.')
              : t('No sound yet. Is Sokgi allowed to use the microphone? Look in {place}.', {
                  place: t(isWindows ? 'Settings → Privacy & security → Microphone' : 'System Settings → Privacy & Security → Microphone'),
                })}
          </p>
        )}
      </>
    ),
    try: (
      <>
        <h1 className="onboarding-title">{t(hasRecorded ? 'That’s it' : 'Try it')}</h1>
        <p className="onboarding-text">
          {hasRecorded
            ? t('Your first recording is saved. You can listen to it, correct it and export it.')
            : t('Press Record and say a sentence or two. Press Stop when you are done.')}
        </p>
        <Sheet>
          {isRecording || lines.length > 0 ? (
            <>
              {lines.map((line) => (
                <div key={line.id} className="transcript-row no-timestamps">
                  <p className={clsx('transcript-text', hasKorean(line.text) && 'whole-words')}>{line.text}</p>
                </div>
              ))}
              {isRecording && (
                <div className="transcript-row transcript-live-row no-timestamps">
                  <p className={clsx('transcript-text transcript-live-text', hasKorean(liveText) && 'whole-words')}>
                    <span key={lines.length} className={liveText ? '' : 'live-listening'}>
                      <LiveWords text={liveText} placeholder={t('Listening…')} />
                    </span>
                    <LiveCursor position={`${lines.length} ${liveText}`} />
                  </p>
                </div>
              )}
            </>
          ) : (
            <p className="onboarding-sheet-hint">{t('Your words will appear here.')}</p>
          )}
        </Sheet>
        {!hasRecorded && (
          <div className="onboarding-record">
            {chosen?.installed ? (
              <>
                <RecordButton
                  isRecording={isRecording}
                  change={recordingChange}
                  hint={t(isRecording ? 'Stop' : 'Record')}
                  onClick={onToggleRecording}
                />
                {isRecording && <LiveWaveform />}
              </>
            ) : downloading ? (
              <span className="onboarding-check-text">
                {t('You can record as soon as the model is here.')}
              </span>
            ) : (
              <button type="button" className="primary-btn" onClick={() => onChooseModel(modelId)}>
                {t('Download the model')}
              </button>
            )}
          </div>
        )}
      </>
    ),
  };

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
          {pages[step]}
        </div>

        <footer className="onboarding-footer">
          <div className="onboarding-download" aria-live="polite">
            {downloading && step !== 'model' && (
              <>
                <span>
                  {t('Downloading {model}', { model: chosen!.name })} · {Math.round(download.percent)}%
                </span>
                <div className="import-progress-bar">
                  <div className="import-progress-fill" style={{ width: `${download.percent}%` }} />
                </div>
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
              <button type="button" className="dock-pill-btn" disabled={isRecording} onClick={finish}>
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
                <button type="button" className="primary-btn" onClick={finish}>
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
