import { Cpu, Download, ExternalLink } from 'lucide-react';
import { modelsGuideUrl, type Engine, type ModelRow } from '../domain/models';
import { currentLocale, t } from '../i18n';
import { backend } from '../lib/backend';
import { showError } from '../lib/errors';

export function EngineIcon({ engine }: { engine?: Engine }) {
  if (engine !== 'tinyasr') return null;
  return <Cpu className="engine-icon" aria-hidden size={16} strokeWidth={1.8} />;
}

export function modelChoice(m: ModelRow) {
  return {
    value: m.id,
    text: m.name,
    trailing: !m.installed && (
      <Download className="model-download-icon" size={15} strokeWidth={1.7}
        role="img" aria-label={t('Download required')}>
        <title>{t('Download required')}</title>
      </Download>
    ),
    tone: m.engine,
    icon: <EngineIcon engine={m.engine} />,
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
