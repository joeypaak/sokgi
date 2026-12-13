import { createAudioPlayer, type AudioStatus } from 'expo-audio';
import { getDocumentAsync } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { isSupportedAudioPath, SUPPORTED_AUDIO_EXTENSIONS } from '@sokgi/shared/audio';
import { storeImport, type Recording } from './library';

// Read the actual track length, never estimate it from compressed file size.
async function probeDuration(uri: string): Promise<number> {
  const player = createAudioPlayer(uri);
  const unsupported = new Error(
    'This device could not play the file. Try another MP3, M4A or WAV.',
  );
  try {
    return await new Promise<number>((resolve, reject) => {
      const timer = setTimeout(() => finish(), 15000);
      const listener = player.addListener('playbackStatusUpdate', check);
      function finish(duration?: number) {
        clearTimeout(timer);
        listener.remove();
        if (duration) resolve(duration);
        else reject(unsupported);
      }
      function check(status: AudioStatus) {
        if (status.error) finish();
        else if (status.isLoaded && status.duration > 0 && Number.isFinite(status.duration))
          finish(status.duration);
      }
      check(player.currentStatus);
    });
  } finally {
    player.remove();
  }
}

export async function importAudio(): Promise<Recording | null> {
  const selection = await getDocumentAsync({
    type: 'audio/*',
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (selection.canceled) return null;
  const { name, uri } = selection.assets[0];
  const copy = new File(uri);
  try {
    if (!isSupportedAudioPath(name)) {
      throw new Error(
        `Choose an audio file: ${SUPPORTED_AUDIO_EXTENSIONS.join(', ').toUpperCase()}.`,
      );
    }
    if (!copy.size) throw new Error('The selected audio file is empty.');
    const durationSec = await probeDuration(uri);
    return await storeImport(copy, name, durationSec);
  } finally {
    // Only remove the picker's cache copy. The source belongs to the user.
    if (
      copy.uri.startsWith(Paths.cache.uri + (Paths.cache.uri.endsWith('/') ? '' : '/')) &&
      copy.exists
    )
      copy.delete();
  }
}
