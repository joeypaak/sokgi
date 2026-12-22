import type { AppSettings, ModelInfo, Session } from '@sokgi/shared/session';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  uiLanguage: 'system',
  showTimestamps: true,
  autoScroll: true,
  design: 'soft',
  animations: 'vivid',
  fontSize: 'default',
  defaultModel: 'cohere-transcribe-2-nano',
  defaultLanguage: 'Auto-detect',
  defaultTranscriptMode: 'clean',
  audioFormat: 'm4a',
  globalShortcut: null,
  autoCheckUpdates: true,
};

export const MOCK_MODELS: ModelInfo[] = [
  {
    id: 'cohere-transcribe-2-nano',
    name: 'Cohere Transcribe 2 Nano',
    description:
      'Fast 450M model with Korean & English support, word timestamps, and Clean/Verbatim mode.',
    filename: 'cohere-transcribe-2.0-nano-Q8_0.gguf',
    downloadUrl: '',
    approxSizeMb: 500,
    installed: true,
    installedSizeBytes: 512 * 1024 * 1024,
    localPath: null,
    supportsCleanMode: true,
    isVad: false,
    isCustom: false,
    recommended: true,
    quants: [
      { quant: 'Q8_0', tier: 'standard', filename: 'cohere-transcribe-2.0-nano-Q8_0.gguf', downloadUrl: '', sizeBytes: 527797280, sha256: '', installed: true },
      { quant: 'Q4_K_M', tier: 'compact', filename: 'cohere-transcribe-2.0-nano-Q4_K_M.gguf', downloadUrl: '', sizeBytes: 334728224, sha256: '', installed: false },
    ],
    installedQuant: 'Q8_0',
    source: {
      originalModel: 'CohereLabs/cohere-transcribe-2.0-nano',
      originalUrl: 'https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano',
      ggufRepo: 'handy-computer/cohere-transcribe-2.0-nano-gguf',
      ggufUrl: 'https://huggingface.co/handy-computer/cohere-transcribe-2.0-nano-gguf',
      revision: 'e964315c3683c5c767418452ccce0819f455ac11',
      license: 'Apache-2.0',
    },
  },
  {
    id: 'cohere-transcribe-2',
    name: 'Cohere Transcribe 2',
    description:
      'High-accuracy 2B model for Korean, English, and 14 languages with Clean/Verbatim mode.',
    filename: 'cohere-transcribe-2.0-Q8_0.gguf',
    downloadUrl: '',
    approxSizeMb: 2350,
    installed: false,
    installedSizeBytes: null,
    localPath: null,
    supportsCleanMode: true,
    isVad: false,
    isCustom: false,
    recommended: false,
    quants: [
      { quant: 'Q8_0', tier: 'standard', filename: 'cohere-transcribe-2.0-Q8_0.gguf', downloadUrl: '', sizeBytes: 2352361856, sha256: '', installed: false },
      { quant: 'Q4_K_M', tier: 'compact', filename: 'cohere-transcribe-2.0-Q4_K_M.gguf', downloadUrl: '', sizeBytes: 1404711296, sha256: '', installed: false },
    ],
    installedQuant: null,
    source: {
      originalModel: 'CohereLabs/cohere-transcribe-2.0',
      originalUrl: 'https://huggingface.co/CohereLabs/cohere-transcribe-2.0',
      ggufRepo: 'handy-computer/cohere-transcribe-2.0-gguf',
      ggufUrl: 'https://huggingface.co/handy-computer/cohere-transcribe-2.0-gguf',
      revision: 'c5ee570b152bafdede71a08da15a10526d889209',
      license: 'Apache-2.0',
    },
  },
  {
    id: 'silero-vad-v6.2',
    name: 'Silero VAD v6.2',
    description: 'Lightweight voice activity detector for pause-aware live transcription.',
    filename: 'silero-vad-v6.2-F32.gguf',
    downloadUrl: '',
    approxSizeMb: 2,
    installed: true,
    installedSizeBytes: 1_250_000,
    localPath: null,
    supportsCleanMode: false,
    isVad: true,
    isCustom: false,
    recommended: false,
    quants: [
      { quant: 'F32', tier: 'standard', filename: 'silero-vad-v6.2-F32.gguf', downloadUrl: '', sizeBytes: 1241056, sha256: '', installed: true },
    ],
    installedQuant: 'F32',
    source: {
      originalModel: 'snakers4/silero-vad',
      originalUrl: 'https://github.com/snakers4/silero-vad',
      ggufRepo: 'handy-computer/silero-vad-v6.2-gguf',
      ggufUrl: 'https://huggingface.co/handy-computer/silero-vad-v6.2-gguf',
      revision: 'a9b2d61c20ae4ddf3644edb34969e8185a485448',
      license: 'MIT',
    },
  },
];

export const INITIAL_SESSIONS: Session[] = [
  {
    id: 'coagulation-lab-04',
    kind: 'live',
    title: 'Coagulation Lab — Lecture 04',
    pinned: true,
    createdAt: 'Today, 2:10 PM',
    updatedAt: 'Today, 2:54 PM',
    durationSec: 18,
    language: 'Korean',
    model: 'cohere-transcribe-2-nano',
    transcriptMode: 'clean',
    audioSource: 'mic',
    audioPath: null,
    audioFormat: null,
    notes: 'Key exam point: aPTT monitors unfractionated heparin (target 1.5–2.5x normal).',
    segments: [
      {
        id: 'cl-1',
        timestampSec: 0,
        text: '오늘 강의에서는 출혈 관련 응고 검사 중에서 aPTT와 트롬빈 시간의 임상적 차이를 정리합니다.',
      },
      {
        id: 'cl-2',
        timestampSec: 6,
        text: 'aPTT는 비분획 헤파린 모니터링에 주로 쓰이며, 목표 범위는 보통 정상치의 1.5에서 2.5배입니다.',
      },
      {
        id: 'cl-3',
        timestampSec: 13,
        text: '반면 트롬빈 시간은 혈장에 트롬빈을 직접 넣어 피브린 응고가 생길 때까지의 마지막 단계만 평가합니다.',
      },
    ],
  },
  {
    id: 'harry-potter',
    kind: 'live',
    title: 'Harry Potter',
    pinned: false,
    createdAt: 'Today, 8:42 PM',
    updatedAt: 'Today, 8:44 PM',
    durationSec: 8,
    language: 'English',
    model: 'cohere-transcribe-2-nano',
    transcriptMode: 'clean',
    audioSource: 'mic',
    audioPath: null,
    audioFormat: null,
    notes: '',
    segments: [
      { id: 'hp-1', timestampSec: 0, text: 'Harry Potter is a fictional, fantasy' },
      { id: 'hp-2', timestampSec: 2, text: 'novel written by J.K. Rowling.' },
      { id: 'hp-3', timestampSec: 4, text: 'It was adapted as an 8-series movie' },
      { id: 'hp-4', timestampSec: 6, text: 'and was a success.' },
    ],
  },
];

export const HARRY_POTTER_DEMO_LINES: string[] = [
  'The first book, Philosopher’s Stone, was published in 1997',
  'and quickly became a global phenomenon across generations.',
];

export const GENERAL_DEMO_LINES: string[] = [
  'Local transcription is running directly on this device.',
  'Each spoken phrase appears here in real time with its timestamp.',
];
