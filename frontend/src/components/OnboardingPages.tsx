import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import clsx from 'clsx';
import { Check, Laptop, Layers2, Mic } from 'lucide-react';
import {
  MODEL_CAUTION,
  AUDIO_SOURCE_LABELS,
  AUDIO_SOURCES,
  formatBytes,
  type AudioSource,
  type TranscriptSegment,
} from '../domain/session';
import { ModelGuideLink, ModelIcon } from './ModelChoice';
import { modelTone, type ModelRow } from '../domain/models';
import { useSoundCheck } from '../hooks/useSoundCheck';
import { languageChoices, t } from '../i18n';
import { hasKorean } from '../lib/korean';
import { reducedMotion } from '../lib/motion';
import { isWindows, platform } from '../platform';
import { LiveWaveform } from './LiveWaveform';
import { LiveCursor, LiveWords } from './LiveWords';
import { RecordButton, type RecordingChange } from './RecordButton';
import { Dropdown } from './ui/Dropdown';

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
      <div className="transcript-column has-lines" style={{ '--transcript-size': 15.5 } as CSSProperties}>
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
  choices: { value: T; title: ReactNode; text: string; tone?: string; icon?: ReactNode; side?: ReactNode }[];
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
          data-engine={c.tone}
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

export function WelcomePage({ language, onChange }: { language: string; onChange: (language: string) => void }) {
  return (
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
          value={language}
          choices={languageChoices()}
          onChange={onChange}
          width={210}
          label={t('App language')}
        />
      </div>
    </>
  );
}

export function ModelPage({
  models,
  modelId,
  locale,
  onChange,
}: {
  models: ModelRow[];
  modelId: string;
  locale: string;
  onChange: (modelId: string) => void;
}) {
  return (
    <>
      <h1 className="onboarding-title">{t('Choose a speech model')}</h1>
      <p className="onboarding-text">
        {t('It turns speech into text and is downloaded once. After that, Sokgi also works without internet.')}
      </p>
      <Choices
        label={t('Choose a speech model')}
        value={modelId}
        onChange={onChange}
        choices={models.map((m) => ({
          value: m.id,
          tone: modelTone(m, locale),
          icon: <ModelIcon model={m} locale={locale} />,
          title: (
            <>
              {m.name}
              {m.recommended && <span className="model-badge">{t('Recommended')}</span>}
            </>
          ),
          text: t(m.caution ? MODEL_CAUTION : m.description),
          side: m.installed ? t('Installed') : m.quants[0] && formatBytes(m.quants[0].sizeBytes),
        }))}
      />
      <p className="onboarding-note">
        {t('You can add others later in Settings → Models.')}{' '}
        <ModelGuideLink locale={locale} />
      </p>
    </>
  );
}

export function SoundPage({ source, onChange }: { source: AudioSource; onChange: (source: AudioSource) => void }) {
  const soundCheck = useSoundCheck();
  const hears = soundCheck.state === 'hearing';

  return (
    <>
      <h1 className="onboarding-title">{t('What should Sokgi listen to?')}</h1>
      <p className="onboarding-text">{t('You can change this for each session.')}</p>
      <Choices
        label={t('What should Sokgi listen to?')}
        value={source}
        onChange={(to) => {
          soundCheck.stop();
          onChange(to);
        }}
        choices={AUDIO_SOURCES.map((key) => {
          const Icon = SOURCE_ICONS[key];
          return {
            value: key,
            title: t(AUDIO_SOURCE_LABELS[key]),
            text: t(SOURCE_HINTS[key]),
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
                ? t(source === 'system' ? 'Sokgi hears it' : 'Sokgi hears you')
                : source === 'system'
                  ? t('Play a sound…')
                  : t('Say something…')}
            </span>
          </>
        ) : (
          <>
            <span className="onboarding-check-text">
              {t('Your {device} may ask for permission.', { device: platform.device })}
            </span>
            <button type="button" className="primary-btn" onClick={() => soundCheck.start(source)}>
              {t('Check the sound')}
            </button>
          </>
        )}
      </div>
      {soundCheck.state === 'silent' && (
        <p className="onboarding-note">
          {source === 'system'
            ? t('No sound yet. Play a video, for example.')
            : t('No sound yet. Is Sokgi allowed to use the microphone? Look in {place}.', {
                place: t(isWindows ? 'Settings → Privacy & security → Microphone' : 'System Settings → Privacy & Security → Microphone'),
              })}
        </p>
      )}
    </>
  );
}

interface TryPageProps {
  /** What was said so far. */
  lines: TranscriptSegment[];
  liveText: string;
  /** The first recording is done. */
  hasRecorded: boolean;
  isRecording: boolean;
  recordingChange: RecordingChange | null;
  onToggleRecording: () => void;
  hasModel: boolean;
  downloading: boolean;
  onDownloadModel: () => void;
}

export function TryPage({
  lines,
  liveText,
  hasRecorded,
  isRecording,
  recordingChange,
  onToggleRecording,
  hasModel,
  downloading,
  onDownloadModel,
}: TryPageProps) {
  return (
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
          {hasModel ? (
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
            <button type="button" className="primary-btn" onClick={onDownloadModel}>
              {t('Download the model')}
            </button>
          )}
        </div>
      )}
    </>
  );
}
