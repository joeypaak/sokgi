import { Cpu, Download, ExternalLink } from 'lucide-react';
import { modelsGuideUrl, modelTone, type ModelRow } from '../domain/models';
import { currentLocale, t } from '../i18n';
import { backend } from '../lib/backend';
import { showError } from '../lib/errors';

function KoreanFlag() {
  return (
    <svg
      className="flag-icon"
      viewBox="0 0 24 16"
      width={16}
      height={11}
      aria-hidden
    >
      <rect width="24" height="16" rx="2.5" fill="#fff" />
      <g transform="rotate(33.69 12 8)">
        <circle cx="12" cy="8" r="3.8" fill="#0047a0" />
        <path
          d="M8.2 8a3.8 3.8 0 0 1 7.6 0a1.9 1.9 0 0 0-3.8 0a1.9 1.9 0 0 1-3.8 0Z"
          fill="#cd2e3a"
        />
      </g>
      <g stroke="#1f2328" strokeWidth="0.9" strokeLinecap="butt">
        <g transform="translate(5 4.2) rotate(-56.31)">
          <line x1="-2.1" y1="-1.3" x2="2.1" y2="-1.3" />
          <line x1="-2.1" y1="0" x2="2.1" y2="0" />
          <line x1="-2.1" y1="1.3" x2="2.1" y2="1.3" />
        </g>
        <g transform="translate(19 11.8) rotate(-56.31)">
          <line x1="-2.1" y1="-1.3" x2="-0.35" y2="-1.3" />
          <line x1="0.35" y1="-1.3" x2="2.1" y2="-1.3" />
          <line x1="-2.1" y1="0" x2="-0.35" y2="0" />
          <line x1="0.35" y1="0" x2="2.1" y2="0" />
          <line x1="-2.1" y1="1.3" x2="-0.35" y2="1.3" />
          <line x1="0.35" y1="1.3" x2="2.1" y2="1.3" />
        </g>
        <g transform="translate(19 4.2) rotate(56.31)">
          <line x1="-2.1" y1="-1.3" x2="-0.35" y2="-1.3" />
          <line x1="0.35" y1="-1.3" x2="2.1" y2="-1.3" />
          <line x1="-2.1" y1="0" x2="2.1" y2="0" />
          <line x1="-2.1" y1="1.3" x2="-0.35" y2="1.3" />
          <line x1="0.35" y1="1.3" x2="2.1" y2="1.3" />
        </g>
        <g transform="translate(5 11.8) rotate(56.31)">
          <line x1="-2.1" y1="-1.3" x2="2.1" y2="-1.3" />
          <line x1="-2.1" y1="0" x2="-0.35" y2="0" />
          <line x1="0.35" y1="0" x2="2.1" y2="0" />
          <line x1="-2.1" y1="1.3" x2="2.1" y2="1.3" />
        </g>
      </g>
      <rect
        x="0.5"
        y="0.5"
        width="23"
        height="15"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.16"
        strokeWidth="1"
      />
    </svg>
  );
}

export { modelTone };

export function ModelIcon({ model, locale = currentLocale() }: { model: ModelRow; locale?: string }) {
  const tone = modelTone(model, locale);
  if (tone === 'tinyasr') {
    return <Cpu className="engine-icon" aria-hidden size={16} strokeWidth={1.8} />;
  }
  if (tone === 'koasr') {
    return <KoreanFlag />;
  }
  return null;
}

export function modelChoice(m: ModelRow, locale = currentLocale()) {
  return {
    value: m.id,
    text: m.name,
    trailing: !m.installed && (
      <Download className="model-download-icon" size={15} strokeWidth={1.7}
        role="img" aria-label={t('Download required')}>
        <title>{t('Download required')}</title>
      </Download>
    ),
    tone: modelTone(m, locale),
    icon: <ModelIcon model={m} locale={locale} />,
  };
}

export function ModelGuideLink({ locale = currentLocale() }: { locale?: string }) {
  const url = modelsGuideUrl(locale);
  return (
    <button
      type="button"
      className="model-source-link"
      title={url}
      onClick={() => void backend.openUrl(url).catch(showError)}
    >
      {t('Compare models')}
      <ExternalLink size={11} strokeWidth={1.8} aria-hidden />
    </button>
  );
}
