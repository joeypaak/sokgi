import { Directory, File, Paths } from 'expo-file-system';
import { isSupportedAudioPath } from '@sokgi/shared/audio';
import type { Session } from '@sokgi/shared/session';

const directory = new Directory(Paths.document, 'sessions');
export type Recording = Pick<
  Session,
  'id' | 'title' | 'createdAt' | 'notes' | 'segments' | 'durationSec'
> & {
  pinned?: boolean;
  audioPath: string;
  kind: Session['kind'];
};

export const sampleRate = 16000;

export function newRecordingUri() {
  directory.create({ idempotent: true });
  return new File(directory, `${Date.now()}.wav`).uri;
}

function metadata(id: string) {
  return new File(directory, id + '.json');
}

// Index the recordings themselves so a restart between capture and editing
// can't orphan the audio. Resolve the sandbox path anew on every launch.
export function listRecordings(): Recording[] {
  if (!directory.exists) return [];
  const recordings: Recording[] = [];
  for (const file of directory.list()) {
    const match = /^(\d{13})(\.import)?\.([a-z0-9]+)$/.exec(file.name);
    if (!match || !(match[2] ? isSupportedAudioPath(file.name) : match[3] === 'wav')) continue;
    if (!(file instanceof File) || !file.size || (!match[2] && file.size <= 44)) continue;
    const id = match[1];
    const date = new Date(Number(id));
    const info = metadata(id);
    let saved: Partial<Pick<Recording, 'pinned' | 'title' | 'notes' | 'segments' | 'durationSec'>> =
      {};
    if (info.exists) {
      try {
        saved = JSON.parse(info.textSync());
      } catch (error) {
        // A damaged sidecar must not hide every other session or its audio.
        console.warn('Cannot read recording metadata', id, error);
      }
    }
    recordings.push({
      id,
      kind: match[2] ? 'import' : 'live',
      createdAt: date.toISOString(),
      title:
        saved.title || date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }),
      pinned: saved.pinned,
      notes: saved.notes ?? '',
      segments: saved.segments ?? [],
      // Expo writes a 44-byte WAV header followed by 16-bit mono PCM.
      durationSec: match[2] ? (saved.durationSec ?? 0) : (file.size - 44) / (sampleRate * 2),
      audioPath: file.uri,
    });
  }
  return recordings.sort((a, b) => b.id.localeCompare(a.id));
}

export function saveRecording({ id, pinned, title, notes, segments, durationSec }: Recording) {
  const temp = new File(directory, id + '.tmp');
  temp.writeSync(JSON.stringify({ pinned, title, notes, segments, durationSec }));
  temp.moveSync(metadata(id), { overwrite: true });
}

export function deleteRecording(recording: Recording) {
  new File(recording.audioPath).delete();
  const info = metadata(recording.id);
  if (info.exists) info.delete();
}

export async function storeImport(
  source: File,
  name: string,
  durationSec: number,
): Promise<Recording> {
  directory.create({ idempotent: true });
  const id = String(Date.now());
  const ext = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
  const audio = new File(directory, `${id}.import.${ext}`);
  const session: Recording = {
    id,
    kind: 'import',
    title: name.slice(0, name.lastIndexOf('.')).trim() || name,
    createdAt: new Date(Number(id)).toISOString(),
    durationSec,
    audioPath: audio.uri,
    notes: '',
    segments: [],
  };
  try {
    await source.copy(audio);
    saveRecording(session);
    return session;
  } catch (error) {
    if (audio.exists) audio.delete();
    throw error;
  }
}
