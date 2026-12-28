import { transcribes, type ModelInfo } from './session';

const nano = 'cohere-transcribe-2-nano';

export const starterDescriptions: Record<string, string> = {
  [nano]: 'Quick on every computer. Korean and English.',
  'cohere-transcribe-2': 'More accurate and for more languages, but slower.',
};

/** Offer packs in the app language and keep an existing choice on repeat visits. */
export function onboardingModels(
  models: ModelInfo[],
  locale: string,
  defaultModel: string,
  picked: string | null,
) {
  const current = models.find((m) => m.id === defaultModel && m.installed);
  const tiny = `tinyasr-${locale}`;
  const apple = `apple-speech-${locale}`;
  const offered = models.filter((m) =>
    Object.hasOwn(starterDescriptions, m.id) || m.id === tiny || m.id === apple || m === current,
  );
  const chosen = offered.find((m) => m.id === picked) ?? current ??
    offered.find((m) => m.id === defaultModel && Object.hasOwn(starterDescriptions, m.id));
  const lighter = offered.some((m) => m.id === nano && m.caution) && offered.some((m) => m.id === tiny);
  return { offered, modelId: chosen?.id ?? (lighter ? tiny : nano) };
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