import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { getCurrentWebview, type DragDropEvent } from '@tauri-apps/api/webview';
import { open } from '@tauri-apps/plugin-dialog';
import type {
  AppSettings,
  DownloadProgress,
  ModelInfo,
  RecordingStatus,
  SearchHit,
  Session,
  SessionKind,
  TranscriptSegment,
} from '@sokgi/shared/session';

import { SUPPORTED_AUDIO_EXTENSIONS } from '@sokgi/shared/audio';

export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export const backend = {
  listSessions: () => invoke<Session[]>('list_sessions'),
  getSession: (id: string) => invoke<Session>('get_session', { id }),
  createSession: (args: {
    title: string;
    kind?: SessionKind;
    language?: string;
    model?: string;
    transcriptMode?: string;
    audioSource?: string;
  }) => invoke<Session>('create_session', args),
  renameSession: (id: string, title: string) =>
    invoke<void>('rename_session', { id, title }),
  togglePinSession: (id: string) =>
    invoke<boolean>('toggle_pin_session', { id }),
  deleteSession: (id: string) => invoke<void>('delete_session', { id }),
  updateSessionMeta: (
    id: string,
    patch: {
      language?: string;
      model?: string;
      transcriptMode?: string;
      audioSource?: string;
    },
  ) => invoke<void>('update_session_meta', { id, ...patch }),
  updateSessionNotes: (id: string, notes: string) =>
    invoke<void>('update_session_notes', { id, notes }),
  updateSegment: (sessionId: string, segmentId: string, text: string) =>
    invoke<void>('update_segment', { sessionId, segmentId, text }),
  deleteSegment: (sessionId: string, segmentId: string) =>
    invoke<void>('delete_segment', { sessionId, segmentId }),
  searchSessions: (query: string) =>
    invoke<SearchHit[]>('search_sessions', { query }),

  getSettings: () => invoke<AppSettings>('get_settings'),
  updateSettings: (settings: AppSettings) =>
    invoke<void>('update_settings', { settings }),
  openDataFolder: () => invoke<void>('open_data_folder'),
  setGlobalShortcut: (shortcut: string | null) =>
    invoke<void>('set_global_shortcut', { shortcut }),

  listModels: () => invoke<ModelInfo[]>('list_models'),
  downloadModel: (modelId: string, quant?: string) =>
    invoke<ModelInfo>('download_model', { modelId, quant: quant ?? null }),
  cancelModelDownload: (modelId: string) =>
    invoke<void>('cancel_model_download', { modelId }),
  deleteModel: (modelId: string) => invoke<void>('delete_model', { modelId }),
  openModelPage: (modelId: string, page: 'original' | 'gguf') =>
    invoke<void>('open_model_page', { modelId, page }),
  importLocalModel: (path: string) =>
    invoke<ModelInfo>('import_local_model', { path }),

  getRecordingStatus: () => invoke<RecordingStatus>('get_recording_status'),
  startRecording: (sessionId: string) =>
    invoke<RecordingStatus>('start_recording', { sessionId }),
  stopRecording: () => invoke<string | null>('stop_recording'),
  deleteSessionAudio: (sessionId: string) =>
    invoke<void>('delete_session_audio', { sessionId }),
  getPlayableAudioUrl: async (sessionId: string): Promise<string | null> => {
    const path = await invoke<string | null>('get_playable_audio_path', {
      sessionId,
    });
    return path ? convertFileSrc(path) : null;
  },
  retranscribeSession: (sessionId: string) =>
    invoke<Session>('retranscribe_session', { sessionId }),
  transcribeAudioFile: (
    filePath: string,
    options?: {
      model?: string;
      language?: string;
      transcriptMode?: string;
    },
  ) => invoke<Session>('transcribe_audio_file', { filePath, ...options }),
  cancelImportTranscription: () => invoke<void>('cancel_import_transcription'),

  pickAudioFiles: async (): Promise<string[]> => {
    const selected = await open({
      multiple: true,
      filters: [
        {
          name: 'Audio',
          extensions: [...SUPPORTED_AUDIO_EXTENSIONS],
        },
      ],
    });
    if (Array.isArray(selected)) return selected;
    return typeof selected === 'string' ? [selected] : [];
  },

  pickGgufModelFile: async (): Promise<string | null> => {
    const selected = await open({
      multiple: false,
      filters: [{ name: 'GGUF Model', extensions: ['gguf'] }],
    });
    return typeof selected === 'string' ? selected : null;
  },

  onTranscriptDraft: (
    cb: (payload: { sessionId: string; timestampSec: number; text: string }) => void,
  ): Promise<UnlistenFn> => listen('transcript-draft', (e) => cb(e.payload as never)),

  onTranscriptCommitted: (
    cb: (payload: {
      sessionId: string;
      segments: TranscriptSegment[];
      durationSec: number;
    }) => void,
  ): Promise<UnlistenFn> =>
    listen('transcript-committed', (e) => cb(e.payload as never)),

  onRecordingLevel: (
    cb: (payload: { sessionId: string; level: number; elapsedSec: number }) => void,
  ): Promise<UnlistenFn> =>
    listen('recording-level', (e) => cb(e.payload as never)),

  onRecordingStopped: (
    cb: (payload: {
      sessionId: string;
      audioPath: string | null;
      audioFormat: string | null;
      durationSec: number;
    }) => void,
  ): Promise<UnlistenFn> =>
    listen('recording-stopped', (e) => cb(e.payload as never)),

  onModelDownloadProgress: (
    cb: (payload: DownloadProgress) => void,
  ): Promise<UnlistenFn> =>
    listen('model-download-progress', (e) => cb(e.payload as never)),

  onImportProgress: (
    cb: (payload: { filename: string; percent: number; stage: string }) => void,
  ): Promise<UnlistenFn> =>
    listen('import-progress', (e) => cb(e.payload as never)),

  /** The other Sokgi app changed sessions or settings in the shared store. */
  onDataChanged: (cb: () => void): Promise<UnlistenFn> =>
    listen('data-changed', () => cb()),

  onTrayToggleRecording: (cb: () => void): Promise<UnlistenFn> =>
    listen('tray-toggle-recording', () => cb()),

  onTrayCheckUpdates: (cb: () => void): Promise<UnlistenFn> =>
    listen('tray-check-updates', () => cb()),

  onDragDrop: (cb: (event: DragDropEvent) => void): Promise<UnlistenFn> =>
    getCurrentWebview().onDragDropEvent((e) => cb(e.payload)),
};
