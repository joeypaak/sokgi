import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { demoSession, INITIAL_SESSIONS } from '../demo/sessions';
import type {
  AppSettings,
  AudioSource,
  Session,
  TranscribeOptions,
  TranscriptSegment,
} from '../domain/session';
import { person } from '../domain/speakers';
import { t } from '../i18n';
import { backend, isNative } from '../lib/backend';
import { showError } from '../lib/errors';
import { saves } from '../lib/saves';
import { useBackendEvent } from './useBackendEvent';

/** Saves a change in Go. The browser preview has no Go and forgets it. */
function save(call: () => Promise<unknown>) {
  if (isNative()) void saves.run(call).catch(showError);
}

/**
 * All sessions, and everything that changes them. A change shows at once; Go
 * saves it in the meantime.
 */
export function useSessions() {
  const native = isNative();
  const [sessions, setSessions] = useState<Session[]>(native ? [] : INITIAL_SESSIONS);
  const [isRetranscribing, setIsRetranscribing] = useState(false);

  /** Changes one session: `change` has the new values, or makes them from the old. */
  const update = (id: string, change: Partial<Session> | ((session: Session) => Partial<Session>)) =>
    setSessions((prev) =>
      prev.map((s) =>
        s.id === id ? { ...s, ...(typeof change === 'function' ? change(s) : change) } : s,
      ),
    );

  const add = (session: Session) => setSessions((prev) => [session, ...prev]);

  /** Makes an empty session with the default settings. Returns null if that fails. */
  const create = async (settings: AppSettings, title?: string): Promise<Session | null> => {
    const untitled = sessions.filter(
      (s) => s.kind !== 'import' && s.title.startsWith('Untitled Session'),
    ).length;
    const fields = {
      title: title ?? (untitled === 0 ? 'Untitled Session' : `Untitled Session ${untitled + 1}`),
      kind: 'live',
      language: settings.defaultLanguage,
      model: settings.defaultModel,
      transcriptMode: settings.defaultTranscriptMode,
      audioSource: settings.defaultAudioSource,
    } as const;
    try {
      const created = native
        ? await saves.run(() => backend.createSession(fields))
        : demoSession({ ...fields, conversation: settings.defaultConversation });
      add(created);
      return created;
    } catch (err) {
      showError(err);
      return null;
    }
  };

  const remove = async (id: string) => {
    try {
      if (native) await saves.run(() => backend.deleteSession(id));
      setSessions((prev) => prev.filter((s) => s.id !== id));
      return true;
    } catch (err) {
      showError(err);
      return false;
    }
  };

  const rename = (id: string, title: string) => {
    update(id, { title });
    save(() => backend.renameSession(id, title));
  };

  const togglePin = (id: string) => {
    update(id, (s) => ({ pinned: !s.pinned }));
    save(() => backend.togglePinSession(id));
  };

  const changeOptions = (
    id: string,
    patch: Partial<TranscribeOptions & { audioSource: AudioSource }>,
  ) => {
    update(id, patch);
    save(() => backend.updateSessionMeta(id, patch));
  };

  const changeNotes = (id: string, notes: string) => {
    update(id, { notes });
    if (native) saves.latest(`notes:${id}`, () => backend.updateSessionNotes(id, notes), showError);
  };

  const changeLine = (id: string, segmentId: string, text: string) => {
    update(id, (s) => ({
      segments: s.segments.map((seg) => (seg.id === segmentId ? { ...seg, text } : seg)),
    }));
    save(() => backend.updateSegment(id, segmentId, text));
  };

  const removeLine = (id: string, segmentId: string) => {
    update(id, (s) => ({ segments: s.segments.filter((seg) => seg.id !== segmentId) }));
    save(() => backend.deleteSegment(id, segmentId));
  };

  // Only one session is recording. Remember its committed IDs across events,
  // including lines deleted by hand, so a replay cannot bring them back.
  const committed = useRef<{ id: string; ids: Set<string> } | null>(null);
  const addLines = (id: string, segments: TranscriptSegment[], durationSec: number) => {
    if (committed.current?.id !== id) {
      const earlier = sessions.find((s) => s.id === id)?.segments ?? [];
      committed.current = { id, ids: new Set(earlier.map((seg) => seg.id)) };
    }
    const { ids } = committed.current;
    const fresh = segments.filter((seg) => {
      if (ids.has(seg.id)) return false;
      ids.add(seg.id);
      return true;
    });
    if (!fresh.length) return;
    update(id, (s) => ({
      durationSec: Math.max(s.durationSec, durationSec),
      segments: [...s.segments, ...fresh],
    }));
  };

  const renameSpeaker = (id: string, speaker: string, name: string) => {
    const session = sessions.find((s) => s.id === id);
    if (!session) return;
    // Several numbers can stand for one person; they all get the new name.
    const numbers = new Set([speaker]);
    for (const n of Object.keys(session.speakerNames)) {
      if (person(n, session.speakerNames) === speaker) numbers.add(n);
    }
    const speakerNames = { ...session.speakerNames };
    for (const n of numbers) {
      if (name) speakerNames[n] = name;
      else delete speakerNames[n];
    }
    update(id, { speakerNames });
    save(() => backend.renameSpeaker(id, speaker, name));
  };

  /** Says who spoke these lines. null stands for somebody new. */
  const setSpeaker = (id: string, segmentIds: string[], speaker: string | null) => {
    const session = sessions.find((s) => s.id === id);
    if (!session) return;
    const taken = [
      ...session.segments.map((s) => Number(s.speaker ?? 0)),
      ...Object.keys(session.speakerNames).map(Number),
    ];
    const to = speaker ?? String(Math.max(0, ...taken) + 1);
    const ids = new Set(segmentIds);
    update(id, (s) => ({
      segments: s.segments.map((seg) => (ids.has(seg.id) ? { ...seg, speaker: to } : seg)),
    }));
    save(() => backend.setSpeaker(id, segmentIds, to));
  };

  const removeAudio = async (id: string) => {
    try {
      if (native) await saves.run(() => backend.deleteSessionAudio(id));
      update(id, { audioPath: null, audioFormat: null });
      if (native) toast.success(t('Saved audio deleted'));
    } catch (err) {
      showError(String(err).includes('stop recording before deleting audio')
        ? t('Stop recording before deleting audio.')
        : err);
    }
  };

  const retranscribe = async (id: string, model: string) => {
    if (!native) return;
    setIsRetranscribing(true);
    try {
      // Usually it has this model already. Go has to know before it starts.
      update(id, { model });
      await saves.run(() => backend.updateSessionMeta(id, { model }));
      const { segments, durationSec } = await backend.retranscribeSession(id);
      // Notes, names and other settings may have changed during transcription.
      update(id, { segments, durationSec });
      toast.success(t('Re-transcription complete'));
    } catch (err) {
      showError(err);
    } finally {
      setIsRetranscribing(false);
    }
  };

  useBackendEvent(backend.onSpeakersCorrected, ({ sessionId, speakers }) =>
    update(sessionId, (s) => ({
      segments: s.segments.map((seg) =>
        speakers[seg.id] ? { ...seg, speaker: speakers[seg.id] } : seg,
      ),
    })),
  );

  return {
    all: sessions,
    setSessions: (saved: Session[]) => {
      committed.current = null;
      setSessions(saved);
    },
    add,
    update,
    create,
    remove,
    rename,
    togglePin,
    changeOptions,
    changeNotes,
    changeLine,
    removeLine,
    addLines,
    renameSpeaker,
    setSpeaker,
    removeAudio,
    retranscribe,
    isRetranscribing,
  };
}

export type Sessions = ReturnType<typeof useSessions>;
