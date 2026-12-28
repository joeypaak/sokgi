import { transcribes, type ModelInfo } from './session';

const nano = 'cohere-transcribe-2-nano';

export const starterDescriptions: Record<string, string> = {
  [nano]: 'Quick on every computer. Korean and English.',
  'cohere-transcribe-2': 'More accurate and for more languages, but slower.',
};

const koasr = 'koasr-nano-450m';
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
    name: engine === 'tinyasr' ? 'TinyASR' : 'Apple Speech',
    installedSizeBytes: installed && size ? size : null,
    quants: selected.quants.map((q) => ({ ...q, sizeBytes: size })),
  };
}

export function modelRows(models: ModelInfo[], locale: string, language: string, selected: string) {
  const spoken = models.find((m) => m.id === selected)?.language || language;
  const korean = language === 'Korean' || locale === 'ko' || spoken === 'Korean';
  const preferred = spoken === 'English' || spoken === 'Korean' ? spoken : korean ? 'Korean' : 'English';
  const order = korean ? [koasr, nano, 'cohere-transcribe-2'] : [nano, 'cohere-transcribe-2', koasr];
  order.push('tinyasr', 'apple-speech');
  const rank = (m: ModelRow) => {
    const index = order.indexOf(m.engine ?? m.id);
    return index < 0 ? order.length : index;
  };
  const rows: ModelRow[] = [];
  for (const m of models) {
    // Older sessions can still reference Qwen, but it is no longer offered.
    if (!transcribes(m) || m.id.startsWith('qwen3-asr-')) continue;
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
    Object.hasOwn(starterDescriptions, m.id) || m.id === koasr || m.engine || m.id === defaultModel,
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
    m.installed && transcribes(m) && (!wanted || !m.language || m.language === wanted.language),
  );
  const other = suitable.find((m) => m.id === defaultModel) ?? suitable[0] ?? null;
  return { wanted, other };
}

export function modelForDisplay(model: ModelInfo, translate: (key: string) => string): ModelInfo {
  if (model.language) {
    const name = model.name.replace(model.language, translate(model.language));
    return { ...model, name };
  }
  return model.caution && model.recommended ? { ...model, recommended: false } : model;
}
