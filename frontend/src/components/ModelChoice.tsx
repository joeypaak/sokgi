import { AudioLines, Cpu } from 'lucide-react';
import { type Engine, type ModelRow } from '../domain/models';
import { t } from '../i18n';

export function EngineIcon({ engine }: { engine?: Engine }) {
  if (!engine) return null;
  const Icon = engine === 'tinyasr' ? Cpu : AudioLines;
  return <Icon className="engine-icon" aria-hidden size={16} strokeWidth={1.8} />;
}

export function modelChoice(m: ModelRow) {
  return {
    value: m.id,
    text: m.installed ? m.name : t('{name} (not downloaded)', { name: m.name }),
    tone: m.engine,
    icon: <EngineIcon engine={m.engine} />,
  };
}

export function packLanguages(m: ModelRow) {
  return m.packs?.map((p) => t(p.language!)).join(' · ');
}
