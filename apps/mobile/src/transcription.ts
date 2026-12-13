import { isRunningInExpoGo, requireOptionalNativeModule, type NativeModule } from 'expo';
import { Directory, Paths } from 'expo-file-system';
import type { Recording } from './library';
import type { TranscriptSegment } from '@sokgi/shared/session';

declare class SokgiAsr extends NativeModule<{ onProgress: (event: { message: string }) => void }> {
  modelsReady(directory: string): boolean;
  prepare(): boolean;
  cancel(): void;
  transcribe(directory: string, audio: string, duration: number): Promise<string>;
}

export const expoGo = isRunningInExpoGo();
const engine = expoGo ? null : requireOptionalNativeModule<SokgiAsr>('SokgiAsr');
const models = new Directory(Paths.document, 'models');
export const modelReady = () => engine?.modelsReady(models.uri) ?? false;

export async function transcribe(
  session: Recording,
  progress: (message: string) => void,
  signal: AbortSignal,
): Promise<TranscriptSegment[]> {
  signal.throwIfAborted();
  if (!engine) throw new Error('Rebuild the native app to install Sokgi transcription.');
  if (!engine.prepare()) throw new Error('Another transcription is running.');
  const cancel = () => engine.cancel();
  const listener = engine.addListener('onProgress', ({ message }) => progress(message));
  signal.addEventListener('abort', cancel);
  try {
    const result = await engine.transcribe(models.uri, session.audioPath, session.durationSec);
    signal.throwIfAborted();
    return JSON.parse(result);
  } finally {
    signal.removeEventListener('abort', cancel);
    listener.remove();
  }
}
