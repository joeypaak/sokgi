export type AppMode = 'live' | 'import';

export type SessionKind = 'live' | 'import';

export type AudioSource = 'mic' | 'system' | 'both';

export type TranscriptMode = 'clean' | 'verbatim';

export type AudioFormat = 'm4a' | 'flac' | 'wav';

export type LocalModel =
  | 'cohere-transcribe-2-nano'
  | 'cohere-transcribe-2'
  | 'koasr-nano-450m'
  | 'qwen3-asr-0.6b'
  | 'qwen3-asr-1.7b'
  | (string & {});

/** 'soft' = raised buttons lit by the mouse; 'flat' = the original look. */
export type Design = 'soft' | 'flat';
/** Where the transcript is: in the window, or on a sheet of paper in it. */
export type Layout = 'standard' | 'paper' | 'large-paper';
export type Animations = 'vivid' | 'reduced';

export type ThemePreference = 'system' | 'dark' | 'light';

export interface TranscriptSegment {
  id: string;
  timestampSec: number;
  endSec?: number | null;
  /** "1", "2", … or null when it isn't known who spoke. */
  speaker?: string | null;
  text: string;
}

export interface Session extends TranscribeOptions {
  id: string;
  kind: SessionKind;
  title: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  durationSec: number;
  audioSource: AudioSource;
  audioPath: string | null;
  audioFormat: AudioFormat | null;
  notes: string;
  speakerNames: Record<string, string>;
  segments: TranscriptSegment[];
}

/** How to transcribe. Every session has these, and so does the next import. */
export interface TranscribeOptions {
  model: LocalModel;
  language: string;
  transcriptMode: TranscriptMode;
  /** The mode: true shows who says what, false only the text. */
  conversation: boolean;
}

export interface AppSettings {
  theme: ThemePreference;
  /** 'system' follows the OS; otherwise 'ko' | 'en' | 'ja' | 'zh-Hans'. */
  uiLanguage: string;
  showTimestamps: boolean;
  autoScroll: boolean;
  design: Design;
  layout: Layout;
  animations: Animations;
  /** Of the transcript, in px. */
  fontSize: number;
  defaultModel: LocalModel;
  defaultLanguage: string;
  defaultTranscriptMode: TranscriptMode;
  /** What new sessions listen to. */
  defaultAudioSource: AudioSource;
  audioFormat: AudioFormat;
  globalShortcut: string | null;
  autoCheckUpdates: boolean;
  /** The mode of new sessions. */
  defaultConversation: boolean;
  /** What models run on: '' (automatic), 'processor', 'after-crash' (the
   *  processor, because the graphics card made Sokgi crash) or the id of a
   *  graphics device. */
  device: string;
  /** Where exports go: '' (the Downloads folder), 'ask' (every time) or a folder. */
  downloadLocation: string;
  /** The onboarding was finished or skipped. */
  onboarded: boolean;
  /** The tips that were shown (components/Tips.tsx). */
  seenTips: string[];
}

/** The graphics chips that models can run on. */
export interface Graphics {
  devices: { id: string; name: string; dedicated: boolean }[];
  /** If not, a graphics card can only be used after a restart. */
  started: boolean;
  /** It had a problem, and the processor took over. */
  failed: boolean;
}

/** One downloadable precision level of a model (see GLOSSARY.md: Quant). */
export interface QuantInfo {
  caution?: boolean;
  /** GGUF quantization type, e.g. "Q8_0". */
  quant: string;
  tier: 'standard' | 'compact';
  filename: string;
  downloadUrl: string;
  sizeBytes: number;
  sha256: string;
  installed: boolean;
}

export const QUANT_TIER_LABELS: Record<QuantInfo['tier'], string> = {
  standard: 'Standard',
  compact: 'Compact',
};

/** Where a catalog model's weights come from. */
export interface ModelSource {
  /** Original release, e.g. "Qwen/Qwen3-ASR-1.7B". */
  originalModel: string;
  originalUrl: string;
  /** GGUF conversion Sokgi downloads, e.g. "handy-computer/Qwen3-ASR-1.7B-gguf". */
  ggufRepo: string;
  ggufUrl: string;
  /** Commit of the GGUF repository every download is pinned to. */
  revision: string;
  /** SPDX license identifier. */
  license: string;
}

export const MODEL_CAUTION = 'This model may slow down your computer. Try TinyASR or close other apps.';

export interface ModelInfo {
  language?: string;
  system?: boolean;
  caution?: boolean;
  id: string;
  name: string;
  description: string;
  filename: string;
  downloadUrl: string;
  approxSizeMb: number;
  installed: boolean;
  installedSizeBytes: number | null;
  localPath: string | null;
  supportsCleanMode: boolean;
  /** Can be told the user's words in advance. */
  takesWords: boolean;
  isVad: boolean;
  /** Tells voices apart; writes no text. */
  isSpeakers: boolean;
  isCustom: boolean;
  recommended: boolean;
  /** Downloadable Quants, Standard first. Empty for imported models. */
  quants: QuantInfo[];
  installedQuant: string | null;
  /** Null for imported models. */
  source: ModelSource | null;
}

export interface DownloadProgress {
  modelId: string;
  downloadedBytes: number;
  totalBytes: number | null;
  percent: number;
  status: string;
}

export interface RecordingStatus {
  isRecording: boolean;
  sessionId: string | null;
  elapsedSec: number;
}

/** Something to find, such as a command. The lines are other names for it. */
export interface SearchItem {
  id: string;
  title: string;
  lines: string[];
}

/** The marks are the places of the letters that match. */
export interface SearchHit {
  id: string;
  title: string;
  titleMarks: number[];
  snippet: string;
  snippetMarks: number[];
  score: number;
}

export interface SearchResults {
  sessions: SearchHit[];
  commands: SearchHit[];
}

const MODEL_LABELS: Record<string, string> = {
  'tinyasr-ko': 'TinyASR',
  'tinyasr-en': 'TinyASR',
  'apple-speech-ko': 'Apple Speech',
  'apple-speech-en': 'Apple Speech',
  'cohere-transcribe-2-nano': 'Cohere Transcribe 2 Nano',
  'cohere-transcribe-2': 'Cohere Transcribe 2',
  'koasr-nano-450m': 'KoASR Nano 450M',
  'qwen3-asr-0.6b': 'Qwen3-ASR 0.6B',
  'qwen3-asr-1.7b': 'Qwen3-ASR 1.7B',
};

export const AUDIO_SOURCES: AudioSource[] = ['mic', 'system', 'both'];

export const AUDIO_SOURCE_LABELS: Record<AudioSource, string> = {
  mic: 'Microphone',
  system: 'System Audio',
  both: 'Mic + System Audio',
};

export const AUDIO_FORMAT_LABELS: Record<AudioFormat, string> = {
  m4a: 'M4A · AAC (Default)',
  flac: 'FLAC (Lossless)',
  wav: 'WAV (Uncompressed)',
};

export const LANGUAGE_OPTIONS = [
  'Auto-detect',
  'Korean',
  'English',
  'Japanese',
] as const;

/** False for the models that only help: pause detection and speakers. */
export const transcribes = (m: ModelInfo) => !m.isVad && !m.isSpeakers;

export function getModelLabel(modelId: string, models?: ModelInfo[]): string {
  if (modelId === 'apple-speech-ja' || modelId === 'tinyasr-ja') return '—';
  const fromCatalog = models?.find((m) => m.id === modelId);
  if (fromCatalog) return fromCatalog.name;
  return MODEL_LABELS[modelId] ?? modelId.replace(/^custom:/, '');
}

export function supportsCleanMode(modelId: string, models?: ModelInfo[]): boolean {
  const fromCatalog = models?.find((m) => m.id === modelId);
  if (fromCatalog) return fromCatalog.supportsCleanMode;
  return modelId === 'koasr-nano-450m' || modelId.toLowerCase().includes('cohere');
}

export function takesWords(modelId: string, models: ModelInfo[]): boolean {
  return models.find((m) => m.id === modelId)?.takesWords ?? false;
}

export function formatTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatSrtTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},000`;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  return `${Math.max(1, Math.round(bytes / (1024 * 1024)))} MB`;
}

