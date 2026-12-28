import { transcribes, type ModelInfo } from './session';

const nano = 'cohere-transcribe-2-nano';
const koasr = 'koasr-nano-450m';
const cohere = 'cohere-transcribe-2';

// Labels describe the choice, while sessions keep their stable model IDs.
const choices: Record<string, { title: string; description: string }> = {
  [cohere]: {
    title: 'All-rounder',
    description: 'Higher accuracy across 14 languages. Needs more memory.',
  },
  [koasr]: {
    title: 'KoASR',
    description: 'For Korean speech with English names and technical terms.',
  },
  [nano]: {
    title: 'Fast',
    description: 'Fast live transcription in Korean or English.',
  },
  tinyasr: {
    title: 'Tiny',
    description: 'Korean or English on a slower computer. No graphics card needed.',
  },
};

export function modelChoiceInfo(id: string) {
  return choices[engineOf(id) ?? id];
}

export function modelsGuideUrl(locale: string) {
  return locale === 'ko'
    ? 'https://sokgi.paak.sh/ko/guides/models-and-gguf/'
    : 'https://sokgi.paak.sh/guides/models-and-gguf/';
}

export function modelTone(m: ModelRow, locale: string): string | undefined {
  if (m.engine) return m.engine;
  if (locale === 'ko' && m.id === koasr) return 'koasr';
}

// Preserve older sessions without offering their engines for new work.
export function selectable(m: ModelInfo) {
  return transcribes(m) && !m.system && !m.id.startsWith('apple-speech-') && !m.id.startsWith('qwen3-asr-');
}

export type Engine = 'tinyasr' | 'apple-speech';
export type ModelRow = ModelInfo & { engine?: Engine; packs?: ModelInfo[] };

export function engineOf(id: string): Engine | undefined {
  if (id === 'tinyasr-ko' || id === 'tinyasr-en') return 'tinyasr';
  if (id === 'apple-speech-ko' || id === 'apple-speech-en') return 'apple-speech';
}

export function members(models: ModelInfo[], id: string) {
  const engine = engineOf(id);
  return models.filter((m) => engine ? engineOf(m.id) === engine : m.id === id);
}

// Keep the actual pack ID in saved sessions. Group only for browsing and installation.
export function bundle(packs: ModelInfo[], selected: ModelInfo): ModelRow {
  const engine = engineOf(selected.id);
  if (!engine) return selected;
  const installed = packs.every((p) => p.installed);
  const pending = packs.filter((p) => !p.installed);
  const size = (installed ? packs : pending).reduce((sum, p) => sum + (p.quants[0]?.sizeBytes ?? 0), 0);
  return {
    ...selected, engine, packs, installed,
    installedSizeBytes: installed && size ? size : null,
    quants: selected.quants.map((q) => ({ ...q, sizeBytes: size })),
  };
}

export function modelRows(models: ModelInfo[], locale: string, language: string, selected: string) {
  const spoken = models.find((m) => m.id === selected)?.language || language;
  const korean = language === 'Korean' || locale === 'ko' || spoken === 'Korean';
  const preferred = spoken === 'English' || spoken === 'Korean' ? spoken : korean ? 'Korean' : 'English';
  const order = korean ? [koasr, nano, cohere] : [nano, cohere, koasr];
  order.push('tinyasr');
  const rank = (m: ModelRow) => {
    const index = order.indexOf(m.engine ?? m.id);
    return index < 0 ? order.length : index;
  };
  const rows: ModelRow[] = [];
  for (const m of models) {
    if (!selectable(m)) continue;
    const engine = engineOf(m.id);
    if (engine) {
      if (rows.some((r) => r.engine === engine)) continue;
      const packs = members(models, m.id);
      const pack = packs.find((p) => p.id === selected) ?? packs.find((p) => p.language === preferred) ?? m;
      rows.push(bundle(packs, pack));
    } else {
      rows.push({ ...m, recommended: m.id === order[0] && !m.caution });
    }
  }
  return rows.sort((a, b) => rank(a) - rank(b));
}

export function onboardingModels(
  models: ModelInfo[], locale: string, defaultModel: string, picked: string | null, language = '',
) {
  const offered = modelRows(models, locale, language, defaultModel).filter((m) =>
    modelChoiceInfo(m.id) || m.id === defaultModel,
  );
  const current = offered.find((m) => m.id === defaultModel && m.installed);
  const first = offered[0];
  const lighter = first?.caution ? offered.find((m) => m.engine === 'tinyasr') : undefined;
  const chosen = offered.find((m) => m.id === picked || (m.engine && m.engine === engineOf(picked ?? '')))
    ?? current ?? lighter ?? first;
  return { offered, modelId: chosen?.id ?? nano };
}

/** The default comes first among compatible replacements. A single-language
 * pack can replace another pack for the same language. */
export function modelOptions(models: ModelInfo[], id: string, defaultModel: string) {
  const wanted = models.find((m) => m.id === id && transcribes(m));
  const suitable = models.filter((m) =>
    m.installed && selectable(m) && (!wanted || !m.language || m.language === wanted.language),
  );
  const other = suitable.find((m) => m.id === defaultModel) ?? suitable[0] ?? null;
  return { wanted, other };
}

export function modelForDisplay(model: ModelInfo, translate: (key: string) => string): ModelInfo {
  const choice = modelChoiceInfo(model.id);
  if (choice) {
    return {
      ...model,
      name: translate(choice.title),
      description: choice.description,
      recommended: model.recommended && !model.caution,
    };
  }
  if (model.language) {
    const name = model.name.replace(model.language, translate(model.language));
    return { ...model, name };
  }
  return model.caution && model.recommended ? { ...model, recommended: false } : model;
}
