import { expect, test } from 'bun:test';
import { MOCK_MODELS } from '../src/demo/sessions';
import { modelForDisplay, modelOptions, onboardingModels } from '../src/domain/models';

const nano = MOCK_MODELS[0]!;
const tiny = { ...nano, id: 'tinyasr-ko', name: 'TinyASR · Korean', language: 'Korean', recommended: false };
const apple = { ...tiny, id: 'apple-speech-ko', system: true };
const english = { ...tiny, id: 'tinyasr-en', language: 'English' };

test('onboarding offers local packs and suggests TinyASR if Nano has a warning', () => {
  const models = [{ ...nano, caution: true }, tiny, apple, english];
  const { offered, modelId } = onboardingModels(models, 'ko', '', null);
  expect(offered.map((m) => m.id)).toEqual([nano.id, tiny.id, apple.id]);
  expect(modelId).toBe(tiny.id);
  expect(onboardingModels(models, 'zh-Hans', '', null).modelId).toBe(nano.id);
  expect(onboardingModels(models, 'ko', english.id, null).modelId).toBe(english.id);
  expect(onboardingModels(models, 'ko', english.id, apple.id).modelId).toBe(apple.id);
});

test('a missing pack can use a matching pack or a general model, never another language', () => {
  const missing = { ...tiny, installed: false };
  expect(modelOptions([missing, english], tiny.id, english.id).other).toBeNull();
  expect(modelOptions([missing, english, apple], tiny.id, english.id).other).toBe(apple);
  expect(modelOptions([missing, apple, nano], tiny.id, nano.id).other).toBe(nano);
  expect(modelOptions([missing, { ...nano, isVad: true }], tiny.id, nano.id).other).toBeNull();
});

test('translated labels and warnings leave the stored catalog unchanged', () => {
  expect(modelForDisplay(tiny, () => '한국어').name).toBe('TinyASR · 한국어');
  expect(tiny.name).toBe('TinyASR · Korean');
  expect(modelForDisplay({ ...nano, caution: true }, (s) => s).recommended).toBe(false);
  expect(nano.recommended).toBe(true);
});