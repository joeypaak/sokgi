import { expect, test } from 'bun:test';
import { MOCK_MODELS } from '../src/demo/sessions';
import { modelRows, modelForDisplay, modelOptions, modelsGuideUrl, modelTone, onboardingModels } from '../src/domain/models';

const nano = MOCK_MODELS[0]!;
const tiny = { ...nano, id: 'tinyasr-ko', name: 'TinyASR · Korean', language: 'Korean', recommended: false };
const apple = { ...tiny, id: 'apple-speech-ko', system: true };
const english = { ...tiny, id: 'tinyasr-en', language: 'English' };

test('onboarding offers local packs and suggests TinyASR if Nano has a warning', () => {
  const models = [{ ...nano, caution: true }, tiny, apple, english];
  const { offered, modelId } = onboardingModels(models, 'ko', '', null);
  expect(offered.map((m) => m.id)).toEqual([nano.id, tiny.id]);
  expect(modelId).toBe(tiny.id);
  expect(onboardingModels(models, 'zh-Hans', '', null).modelId).toBe(english.id);
  expect(onboardingModels(models, 'ko', english.id, null).modelId).toBe(english.id);
  expect(onboardingModels(models, 'ko', english.id, apple.id).modelId).toBe(english.id);
});

test('a missing pack can use a general model, never Apple Speech or another language', () => {
  const missing = { ...tiny, installed: false };
  expect(modelOptions([missing, english], tiny.id, english.id).other).toBeNull();
  expect(modelOptions([missing, english, apple], tiny.id, english.id).other).toBeNull();
  expect(modelOptions([missing, apple, nano], tiny.id, nano.id).other).toBe(nano);
  expect(modelOptions([missing, { ...nano, isVad: true }], tiny.id, nano.id).other).toBeNull();
});

test('translated labels and warnings leave the stored catalog unchanged', () => {
  expect(modelForDisplay(tiny, (key) => key === 'Tiny' ? '초소형' : key).name).toBe('초소형');
  expect(tiny.name).toBe('TinyASR · Korean');
  expect(modelForDisplay({ ...nano, caution: true }, (s) => s).recommended).toBe(false);
  expect(nano.recommended).toBe(true);
  expect(modelsGuideUrl('ko')).toBe('https://sokgi.paak.sh/ko/guides/models-and-gguf/');
  expect(modelsGuideUrl('en')).toBe('https://sokgi.paak.sh/guides/models-and-gguf/');
  expect(modelsGuideUrl('ja')).toBe('https://sokgi.paak.sh/guides/models-and-gguf/');
});

const koasr = MOCK_MODELS.find((m) => m.id === 'koasr-nano-450m')!;
const both = [apple, { ...apple, id: 'apple-speech-en', language: 'English' }];
const qwen = ['0.6', '1.7'].map((size) => ({ ...nano, id: `qwen3-asr-${size}b` }));
const catalog = [...qwen, ...MOCK_MODELS, ...both];

test('either Korean preference promotes KoASR, keeps one recommendation and hides Qwen and supporting models', () => {
  for (const [locale, speech] of [['ko', 'English'], ['en', 'Korean']]) {
    const rows = modelRows(catalog, locale!, speech!, nano.id);
    expect(rows.filter((m) => m.recommended).map((m) => m.id)).toEqual([koasr.id]);
    expect(rows.map((m) => m.engine ?? m.id)).toEqual([
      koasr.id, nano.id, 'cohere-transcribe-2', 'tinyasr',
    ]);
    expect(onboardingModels(catalog, locale!, qwen[0]!.id, null).offered.some((m) => m.id.startsWith('qwen'))).toBe(false);
  }
  expect(modelRows(catalog, 'en', 'English', '')[0]?.id).toBe(nano.id);
  expect(onboardingModels(catalog, 'ko', '', null).modelId).toBe(koasr.id);
  expect(onboardingModels(catalog, 'ko', nano.id, null).modelId).toBe(nano.id);
});

test('a grouped row retains the chosen pack and counts only missing downloads', () => {
  const packs = [tiny, { ...english, installed: false }];
  const row = modelRows(packs.map((p) => modelForDisplay(p, (key) => key)), 'ko', 'Korean', english.id)[0]!;
  expect(row.name).toBe('Tiny');
  expect(row.id).toBe(english.id);
  expect(row.installed).toBe(false);
  expect(row.quants[0]?.sizeBytes).toBe(english.quants[0]!.sizeBytes);
  expect(row.packs?.map((p) => p.language)).toEqual(['Korean', 'English']);
  expect(modelRows([tiny, english], 'en', 'Korean', '')[0]?.installedSizeBytes).toBe(2 * tiny.quants[0]!.sizeBytes);
  expect(modelRows([apple], 'en', 'English', '')).toEqual([]);
});

test('KoASR is highlighted only when the interface language is Korean', () => {
  expect(modelTone(koasr, 'ko')).toBe('koasr');
  expect(modelTone(koasr, 'en')).toBeUndefined();
  expect(modelTone(koasr, 'ja')).toBeUndefined();
  expect(modelTone(nano, 'ko')).toBeUndefined();
  expect(modelTone({ ...tiny, engine: 'tinyasr' }, 'en')).toBe('tinyasr');
});
