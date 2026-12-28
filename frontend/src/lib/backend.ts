// The bridge between the React UI and the Go backend.
//
// Every function here calls a Go method on internal/app.Service through the
// bindings Wails generates (frontend/bindings, run `wails3 generate bindings`).
// Events flow the other way: Go calls `Event.Emit(name, data)` and we
// subscribe with `Events.On(name, ...)`.
import { Browser, Clipboard, Events, Window } from '@wailsio/runtime';
import * as Service from '../../bindings/github.com/joeypaak/sokgi/internal/app/service';
import type {
  AppSettings,
  DownloadProgress,
  Graphics,
  ModelInfo,
  RecordingStatus,
  SearchItem,
  SearchResults,
  Session,
  SessionKind,
  TranscriptSegment,
} from '../domain/session';
import type { Word } from '../domain/words';

/** True inside the Sokgi app; false in a plain browser (`bun run dev` without Go). */
export function isNative(): boolean {
  // The Wails runtime defines window._wails even in a browser, so look for
  // the webview's message channel instead (macOS WKWebView, Windows WebView2;
  // WebKitGTK on Linux uses the same webkit.messageHandlers name).
  const w = window as unknown as {
    webkit?: { messageHandlers?: Record<string, unknown> };
    chrome?: { webview?: unknown };
  };
  return Boolean(w.webkit?.messageHandlers?.external || w.chrome?.webview);
}

export type UnlistenFn = () => void;

function listen<T>(name: string, cb: (data: T) => void): Promise<UnlistenFn> {
  const off = Events.On(name, (ev: { data: T }) => cb(ev.data));
  return Promise.resolve(off);
}

// The generated bindings use classes with the same fields as our shared
// types; `as unknown as` tells TypeScript they line up.
const cast = <T,>(p: Promise<unknown>) => p as unknown as Promise<T>;

export type WindowButton = 'minimize' | 'maximize' | 'close';

export interface AppInfo {
  version: string;
  platform: 'darwin' | 'windows' | 'linux';
  dataDir: string;
  importExtensions: string[];
}

/** The text that is still changing while someone speaks. */
export interface LiveDraft {
  sessionId: string;
  timestampSec: number;
  text: string;
  /** null when it isn't known (yet) who speaks. */
  speaker: string | null;
}

export const backend = {
  listSessions: () => cast<Session[]>(Service.ListSessions()),
  createSession: (args: {
    title: string;
    kind?: SessionKind;
    language?: string;
    model?: string;
    transcriptMode?: string;
    audioSource?: string;
  }) =>
    cast<Session>(
      Service.CreateSession({
        title: args.title,
        kind: args.kind ?? '',
        language: args.language ?? '',
        model: args.model ?? '',
        transcriptMode: args.transcriptMode ?? '',
        audioSource: args.audioSource ?? '',
      }),
    ),
  renameSession: (id: string, title: string) => cast<void>(Service.RenameSession(id, title)),
  togglePinSession: (id: string) => cast<boolean>(Service.TogglePinSession(id)),
  deleteSession: (id: string) => cast<void>(Service.DeleteSession(id)),
  updateSessionMeta: (
    id: string,
    patch: {
      language?: string;
      model?: string;
      transcriptMode?: string;
      audioSource?: string;
      conversation?: boolean;
    },
  ) =>
    cast<void>(
      Service.UpdateSessionMeta(id, {
        language: patch.language ?? null,
        model: patch.model ?? null,
        transcriptMode: patch.transcriptMode ?? null,
        audioSource: patch.audioSource ?? null,
        conversation: patch.conversation ?? null,
      }),
    ),
  updateSessionNotes: (id: string, notes: string) => cast<void>(Service.UpdateSessionNotes(id, notes)),
  updateSegment: (sessionId: string, segmentId: string, text: string) =>
    cast<void>(Service.UpdateSegment(sessionId, segmentId, text)),
  deleteSegment: (sessionId: string, segmentId: string) =>
    cast<void>(Service.DeleteSegment(sessionId, segmentId)),
  /** Says who spoke the lines a session already has. Leaves the text alone. */
  recognizeSpeakers: (sessionId: string) => cast<Session>(Service.RecognizeSpeakers(sessionId)),
  renameSpeaker: (sessionId: string, speaker: string, name: string) =>
    cast<void>(Service.RenameSpeaker(sessionId, speaker, name)),
  setSpeaker: (sessionId: string, segmentIds: string[], speaker: string) =>
    cast<void>(Service.SetSpeaker(sessionId, segmentIds, speaker)),
  /** The user's words that count for a session: its own, then those for all. */
  listWords: (sessionId: string) => cast<Word[]>(Service.ListWords(sessionId)),
  saveWord: (word: Word) => cast<Word>(Service.SaveWord(word)),
  deleteWord: (id: string) => cast<void>(Service.DeleteWord(id)),
  /** Returns the new text of the lines that it changed, by id. */
  correctSession: (sessionId: string) => cast<Record<string, string>>(Service.CorrectSession(sessionId)),
  /** Loads the text of all sessions, so that search answers at once. */
  openSearch: () => cast<void>(Service.OpenSearch()),
  search: (query: string, commands: SearchItem[]) =>
    cast<SearchResults>(Service.Search(query, commands)),

  getSettings: () => cast<AppSettings>(Service.GetSettings()),
  updateSettings: (settings: AppSettings) => cast<void>(Service.UpdateSettings(settings as never)),
  getGraphics: () => cast<Graphics>(Service.GetGraphics()),
  openDataFolder: () => cast<void>(Service.OpenDataFolder()),
  /** Opens the system's right-click menu. Resolves when it closes. */
  showMenu: (menu: number, labels: string[], x: number, y: number) =>
    cast<void>(Service.ShowMenu(menu, labels, x, y)),
  onMenuPicked: (cb: (pick: { menu: number; item: number }) => void) => listen('menu-picked', cb),
  /** Unlike navigator.clipboard, this also works outside a click in the page. */
  copyText: (text: string) => Clipboard.SetText(text),
  /** Asks for the folder that exports go to. "" if the user cancelled. */
  pickDownloadFolder: () => cast<string>(Service.PickDownloadFolder()),
  // Both return the path of the new file, or "" if the user cancelled.
  exportText: (title: string, ext: 'md' | 'srt', text: string) =>
    cast<string>(Service.ExportText(title, ext, text)),
  exportAudio: (sessionId: string) => cast<string>(Service.ExportAudio(sessionId)),
  showExport: (path: string) => cast<void>(Service.ShowExport(path)),
  setGlobalShortcut: (shortcut: string | null) => cast<void>(Service.SetGlobalShortcut(shortcut)),
  getAppInfo: () => cast<AppInfo>(Service.GetAppInfo()),

  /** The version of a newer Sokgi, or "" if there is none. */
  checkForUpdate: () => cast<string>(Service.CheckForUpdate()),
  installUpdate: () => cast<void>(Service.InstallUpdate()),
  restartToUpdate: () => cast<void>(Service.RestartToUpdate()),

  listModels: () => cast<ModelInfo[]>(Service.ListModels()),
  downloadModel: (modelId: string, quant?: string) =>
    cast<ModelInfo>(Service.DownloadModel(modelId, quant ?? '')),
  cancelModelDownload: (modelId: string) => cast<void>(Service.CancelModelDownload(modelId)),
  deleteModel: (modelId: string) => cast<void>(Service.DeleteModel(modelId)),
  openModelPage: (modelId: string, page: 'original' | 'gguf') =>
    cast<void>(Service.OpenModelPage(modelId, page)),
  openUrl: (url: string) =>
    isNative() ? Browser.OpenURL(url) : Promise.resolve(void window.open(url, '_blank', 'noopener')),

  getRecordingStatus: () => cast<RecordingStatus>(Service.GetRecordingStatus()),
  startRecording: (sessionId: string) => cast<RecordingStatus>(Service.StartRecording(sessionId)),
  stopRecording: async () => (await Service.StopRecording()) || null,
  deleteSessionAudio: (sessionId: string) => cast<void>(Service.DeleteSessionAudio(sessionId)),
  getPlayableAudioUrl: async (sessionId: string): Promise<string | null> =>
    (await Service.GetPlayableAudioURL(sessionId)) || null,
  retranscribeSession: (sessionId: string) => cast<Session>(Service.RetranscribeSession(sessionId)),
  transcribeAudioFile: (
    filePath: string,
    options?: {
      model?: string;
      language?: string;
      transcriptMode?: string;
      conversation?: boolean;
    },
  ) =>
    cast<Session>(
      Service.TranscribeAudioFile(filePath, {
        model: options?.model ?? '',
        language: options?.language ?? '',
        transcriptMode: options?.transcriptMode ?? '',
        conversation: options?.conversation ?? null,
      }),
    ),
  cancelImportTranscription: () => cast<void>(Service.CancelImportTranscription()),
  pickAudioFiles: async (): Promise<string[]> => (await Service.PickAudioFiles()) ?? [],


  onTranscriptDraft: (cb: (p: LiveDraft) => void) => listen('transcript-draft', cb),
  onTranscriptCommitted: (
    cb: (p: {
      sessionId: string;
      segments: TranscriptSegment[];
      durationSec: number;
      draft: LiveDraft;
    }) => void,
  ) => listen('transcript-committed', cb),
  /** Listens without recording. The levels come with an empty sessionId. */
  startSoundCheck: (source: string) => cast<void>(Service.StartSoundCheck(source)),
  stopSoundCheck: () => cast<void>(Service.StopSoundCheck()),
  onRecordingLevel: (
    cb: (p: { sessionId: string; level: number; peaks: number[] | null; elapsedSec: number }) => void,
  ) => listen('recording-level', cb),
  onRecordingError: (
    cb: (p: {
      sessionId: string;
      kind: 'transcribe' | 'transcript' | 'unsaved' | 'audio' | 'link';
      path?: string;
    }) => void,
  ) => listen('recording-error', cb),
  onRecordingStopped: (
    cb: (p: {
      sessionId: string;
      audioPath: string | null;
      audioFormat: string | null;
      durationSec: number;
    }) => void,
  ) => listen('recording-stopped', cb),
  /** After a recording, the model listens again and corrects some speakers. */
  onSpeakersCorrected: (
    cb: (p: { sessionId: string; speakers: Record<string, string> }) => void,
  ) => listen('speakers-corrected', cb),
  onUpdateProgress: (cb: (p: { written: number; total: number }) => void) =>
    listen('wails:updater:download-progress', cb),
  onModelDownloadProgress: (cb: (p: DownloadProgress) => void) => listen('model-download-progress', cb),
  onImportProgress: (cb: (p: { filename: string; percent: number; stage: string }) => void) =>
    listen('import-progress', cb),
  /** Another process changed the data. */
  onDataChanged: (cb: (nothing: unknown) => void) => listen('data-changed', cb),
  onTrayToggleRecording: (cb: (nothing: unknown) => void) => listen('tray-toggle-recording', cb),
  onTrayCheckUpdates: (cb: (nothing: unknown) => void) => listen('tray-check-updates', cb),
  /** Windows only: where the mouse is on the window's buttons. */
  onWindowButtons: (cb: (mouse: { button: WindowButton | ''; pressed: boolean }) => void) =>
    listen('window-buttons', cb),
  /** Windows only: the mouse went down on the bar that moves the window. */
  onTitleBarPressed: (cb: (nothing: unknown) => void) => listen('title-bar-pressed', cb),
  isMaximized: () => Window.IsMaximised(),
  windowButton: (button: WindowButton) =>
    button === 'minimize' ? Window.Minimise() : button === 'maximize' ? Window.ToggleMaximise() : Window.Close(),
  /** Files dropped on an element marked `data-file-drop-target`. */
  onFilesDropped: (cb: (paths: string[]) => void) => listen<string[]>('files-dropped', cb),
};
