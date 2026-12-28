import { afterEach, beforeEach, expect, mock, test } from 'bun:test';
import { Window } from 'happy-dom';
import { act } from 'react';
import type { Session } from '../src/domain/session';
import { INITIAL_SESSIONS, MOCK_MODELS } from '../src/demo/sessions';
import { saves } from '../src/lib/saves';

// Run the real hooks with an isolated document and controlled replies from Go.
const window = new Window();
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: window.navigator });
Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
const { createRoot } = await import('react-dom/client');
const errors = mock(() => {});
const subscribe = async () => () => {};
let report: (issue: { sessionId: string; kind: string; path?: string }) => void;
const tiny = { ...MOCK_MODELS[0], id: 'tinyasr-ko', language: 'Korean', installed: false };
const backend = {
  onModelDownloadProgress: subscribe,
  listModels: mock(async () => [...MOCK_MODELS, tiny]),
  downloadModel: mock(async () => {}),
  onSpeakersCorrected: subscribe,
  onRecordingLevel: subscribe,
  onRecordingStopped: subscribe,
  onRecordingError: async (cb: typeof report) => {
    report = cb;
    return () => {};
  },
  onTranscriptDraft: subscribe,
  onTranscriptCommitted: subscribe,
  onTrayToggleRecording: subscribe,
  onImportProgress: subscribe,
  onFilesDropped: subscribe,
  pickAudioFiles: mock(async () => ['sample.wav']),
  getAppInfo: mock(async () => ({ importExtensions: ['wav', 'mp4'] })),
  transcribeAudioFile: mock(async () => INITIAL_SESSIONS[0]),
  startRecording: mock(async (id: string) => ({ sessionId: id, elapsedSec: 0 })),
  updateSessionNotes: mock(async (_id: string, _notes: string) => {}),
  updateSettings: mock(async (_settings: unknown) => {}),
  updateSessionMeta: mock(async () => {}),
  renameSpeaker: mock(async () => {}),
  deleteSessionAudio: mock(async () => {}),
  retranscribeSession: mock(async () => INITIAL_SESSIONS[0]),
  getPlayableAudioUrl: mock(async (id: string) => `/${id}`),
};
mock.module('../src/lib/backend', () => ({ backend, isNative: () => true }));
mock.module('sonner', () => ({ toast: { error: errors, success: () => {} } }));
const { useSessions } = await import('../src/hooks/useSessions');
const { useSettings } = await import('../src/hooks/useSettings');
const { usePlayback } = await import('../src/hooks/usePlayback');
const { useModels } = await import('../src/hooks/useModels');
const { useMissingModel } = await import('../src/hooks/useMissingModel');
const { useRecording } = await import('../src/hooks/useRecording');
const { useImport } = await import('../src/hooks/useImport');

let root: ReturnType<typeof createRoot>;
let sessions: ReturnType<typeof useSessions>;
let preferences: ReturnType<typeof useSettings>;
let playback: ReturnType<typeof usePlayback>;
let missing: ReturnType<typeof useMissingModel>;
let recording: ReturnType<typeof useRecording>;
let importing: ReturnType<typeof useImport>;
function Page({ current }: { current?: Session }) {
  sessions = useSessions();
  preferences = useSettings();
  playback = usePlayback(current ?? null);
  const models = useModels('');
  missing = useMissingModel({ models, defaultModel: MOCK_MODELS[0].id, sessions });
  recording = useRecording({
    session: sessions.all[0] ?? null,
    sessions,
    createSession: async () => null,
    showSession: () => {},
    prepare: missing.prepareRecording,
    onSaved: () => {},
  });
  importing = useImport({
    settings: preferences.settings,
    isOpen: true,
    withModel: (id, task) => task.run(id),
    onStart: () => {},
    onCreated: sessions.add,
    onDone: () => {},
  });
  return null;
}

const a = { ...INITIAL_SESSIONS[0], id: 'a', audioPath: 'a.wav', speakerNames: { 1: 'Kim', 2: 'Kim' } };
const b = { ...a, id: 'b', audioPath: 'b.wav' };

beforeEach(async () => {
  root = createRoot(document.createElement('div'));
  await act(async () => root.render(<Page />));
  await act(async () => sessions.setSessions([a, b]));
});

afterEach(async () => {
  await act(async () => root.unmount());
  await saves.idle();
  mock.clearAllMocks();
});

test('rapid typing preserves the newest notes for each session across navigation', async () => {
  const first = Promise.withResolvers<void>();
  backend.updateSessionNotes.mockImplementationOnce(() => first.promise);
  await act(async () => sessions.changeNotes('a', '1'));
  await act(async () => {
    sessions.changeNotes('a', '12');
    sessions.changeNotes('a', '123');
    sessions.changeNotes('b', 'other');
  });
  expect(backend.updateSessionNotes.mock.calls).toEqual([['a', '1']]);
  first.resolve();
  await saves.idle();
  expect(backend.updateSessionNotes.mock.calls).toEqual([['a', '1'], ['a', '123'], ['b', 'other']]);
  expect(sessions.all.map((s) => s.notes)).toEqual(['123', 'other']);
});

test('quick settings changes keep both fields and retry a temporary failure', async () => {
  backend.updateSettings.mockRejectedValueOnce(new Error('busy'));
  await act(async () => {
    preferences.update({ theme: 'dark' });
    preferences.update({ fontSize: 19 });
    await saves.idle();
  });
  expect(backend.updateSettings).toHaveBeenCalledTimes(2);
  expect(backend.updateSettings.mock.calls[1][0]).toMatchObject({ theme: 'dark', fontSize: 19 });
  expect(errors).not.toHaveBeenCalled();
});

test('renaming a merged speaker sends one request', async () => {
  await act(async () => sessions.renameSpeaker('a', '1', 'Lee'));
  expect(backend.renameSpeaker.mock.calls).toEqual([['a', '1', 'Lee']]);
  expect(sessions.all[0].speakerNames).toEqual({ 1: 'Lee', 2: 'Lee' });
});

test('failed deletion leaves audio accessible', async () => {
  backend.deleteSessionAudio.mockRejectedValueOnce(new Error('file in use'));
  await act(async () => sessions.removeAudio('a'));
  expect(sessions.all[0].audioPath).toBe('a.wav');
  expect(errors).toHaveBeenCalledTimes(1);
});

test('re-transcription does not replace notes edited while it was running', async () => {
  const reply = Promise.withResolvers<Session>();
  backend.retranscribeSession.mockImplementationOnce(() => reply.promise);
  let done: Promise<void>;
  await act(async () => { done = sessions.retranscribe('a', 'model'); });
  await act(async () => sessions.changeNotes('a', 'kept'));
  await act(async () => {
    reply.resolve({ ...a, durationSec: 456 });
    await done;
  });
  expect(sessions.all[0]).toMatchObject({ notes: 'kept', durationSec: 456 });
});

test('a failed playback lookup never leaves the previous recording selected', async () => {
  await act(async () => root.render(<Page current={a} />));
  expect(playback.hasAudio).toBe(true);
  const reply = Promise.withResolvers<string>();
  backend.getPlayableAudioUrl.mockImplementationOnce(() => reply.promise);
  await act(async () => root.render(<Page current={b} />));
  expect(playback.hasAudio).toBe(false);
  await act(async () => { reply.reject(new Error('missing')); });
  expect(playback.audio.src).toBeUndefined();
  expect(errors).toHaveBeenCalledTimes(1);
});

test('recording waits for session options and ignores a double start', async () => {
  const pending = Promise.withResolvers<void>();
  backend.updateSessionMeta.mockImplementationOnce(() => pending.promise);
  await act(async () => {
    sessions.changeOptions('a', { audioSource: 'system' });
    recording.toggle();
    recording.toggle();
  });
  expect(backend.startRecording).not.toHaveBeenCalled();
  await act(async () => pending.resolve());
  expect(backend.startRecording.mock.calls).toEqual([['a']]);
  expect(recording.sessionId).toBe('a');
});

test('recording needs consent before replacing a missing model', async () => {
  await act(async () => sessions.update('a', { model: 'tinyasr-ko' }));
  await act(async () => recording.toggle());
  expect(missing.dialog.open).toBe(true);
  expect(backend.startRecording).not.toHaveBeenCalled();
  await act(async () => missing.dialog.onOpenChange(false));
  expect(sessions.all[0].model).toBe('tinyasr-ko');
  expect(backend.updateSessionMeta).not.toHaveBeenCalled();
  expect(recording.change).toBeNull();

  await act(async () => recording.toggle());
  await act(async () => missing.dialog.onUseOther());
  expect(backend.updateSessionMeta.mock.calls).toEqual([['a', { model: MOCK_MODELS[0].id }]]);
  expect(backend.startRecording.mock.calls).toEqual([['a']]);
});

for (const close of [false, true]) {
  test(`recording after download with the dialog ${close ? 'closed' : 'open'}`, async () => {
    const pending = Promise.withResolvers<void>();
    backend.downloadModel.mockImplementationOnce(() => pending.promise);
    await act(async () => sessions.update('a', { model: 'tinyasr-ko' }));
    await act(async () => recording.toggle());
    await act(async () => missing.dialog.onDownload());
    expect(backend.startRecording).not.toHaveBeenCalled();
    if (close) await act(async () => missing.dialog.onOpenChange(false));
    backend.listModels.mockResolvedValueOnce([...MOCK_MODELS, { ...tiny, installed: true }]);
    await act(async () => pending.resolve());
    expect(backend.startRecording).toHaveBeenCalledTimes(close ? 0 : 1);
    expect(recording.change).toBeNull();
    expect(sessions.all[0].model).toBe('tinyasr-ko');
  });
}

test('a recording saved outside the database shows its recovery path', () => {
  report({ sessionId: 'a', kind: 'link', path: 'recovery.wav' });
  expect(errors).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
    description: 'recovery.wav', duration: Infinity,
  }));
});

test('an import with no audio copy keeps the transcript and warns the user', async () => {
  backend.transcribeAudioFile.mockResolvedValueOnce({ ...a, id: 'import', audioPath: null });
  await act(async () => importing.pickFiles());
  expect(sessions.all[0].id).toBe('import');
  expect(errors).toHaveBeenCalledTimes(1);
  expect(importing.busy).toBe(false);
});

test('a busy engine stops the batch after one warning', async () => {
  backend.pickAudioFiles.mockResolvedValueOnce(['one.wav', 'two.wav']);
  backend.transcribeAudioFile.mockRejectedValueOnce(new Error('Sokgi is still recording or transcribing'));
  await act(async () => importing.pickFiles());
  expect(backend.transcribeAudioFile).toHaveBeenCalledTimes(1);
  expect(errors).toHaveBeenCalledTimes(1);
  expect(importing.busy).toBe(false);
});

test('import accepts Mac-only formats only when offered by the native decoder', async () => {
  backend.pickAudioFiles.mockResolvedValueOnce(['/tmp/녹음.AIFF']);
  await act(async () => importing.pickFiles());
  expect(backend.transcribeAudioFile).not.toHaveBeenCalled();
  backend.getAppInfo.mockResolvedValueOnce({ importExtensions: ['wav', 'aiff', 'caf'] });
  backend.pickAudioFiles.mockResolvedValueOnce(['/tmp/녹음.AIFF']);
  await act(async () => importing.pickFiles());
  expect(backend.transcribeAudioFile).toHaveBeenCalledTimes(1);
});

test('duplicate commits are ignored within a batch, between events and after a reload', async () => {
  const first = { id: 'one', timestampSec: 1, text: 'first' };
  const second = { id: 'two', timestampSec: 2, text: 'second' };
  await act(async () => sessions.setSessions([{ ...a, segments: [] }]));
  await act(async () => {
    sessions.addLines('a', [first, first], 1);
    sessions.addLines('a', [first, second], 2);
  });
  expect(sessions.all[0].segments).toEqual([first, second]);
  await act(async () => sessions.setSessions([{ ...a, segments: [second] }]));
  await act(async () => sessions.addLines('a', [second, first], 3));
  expect(sessions.all[0].segments).toEqual([second, first]);
});
