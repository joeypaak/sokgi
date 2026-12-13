import { isRunningInExpoGo } from 'expo';
import { File, Paths } from 'expo-file-system';
import { sampleRate, type Recording } from './library';
import type { TranscriptSegment } from '../../core/session';

const model = new File(Paths.document, 'ggml-base.bin');
const url =
  'https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-base.bin';
const modelHash = '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe';
const modelBytes = 147951465;

export const expoGo = isRunningInExpoGo();
export const modelReady = () => model.exists && model.size === modelBytes;

export async function transcribe(
  session: Recording,
  progress: (message: string) => void,
  signal: AbortSignal,
): Promise<TranscriptSegment[]> {
  // Expo Go has no Whisper native module. Load only inside the native workflow.
  const { initWhisper } = await import('whisper.rn/index');
  if (!modelReady()) {
    const partial = new File(Paths.cache, 'ggml-base.part');
    try {
      await File.downloadFileAsync(url, partial, {
        idempotent: true,
        signal,
        onProgress: ({ bytesWritten }) =>
          progress(`Downloading Whisper · ${Math.round((bytesWritten / modelBytes) * 100)}%`),
      });
      if (partial.size !== modelBytes) throw new Error('Incomplete model download. Please retry.');
      progress('Verifying download…');
      if ((await partial.digest('SHA-256')) !== modelHash) {
        throw new Error('Whisper download failed verification. Please retry.');
      }
      signal.throwIfAborted();
      await partial.move(model, { overwrite: true });
    } finally {
      if (partial.exists && partial.uri !== model.uri) partial.delete();
    }
  }
  signal.throwIfAborted();
  progress('Loading Whisper…');
  const context = await initWhisper({ filePath: model.uri, useGpu: false });
  try {
    signal.throwIfAborted();
    progress('Transcribing…');
    const segments: TranscriptSegment[] = [];
    async function recognize(input: string | ArrayBuffer, startSec: number, lengthSec: number) {
      signal.throwIfAborted();
      const options = {
        language: 'auto',
        onProgress: (percent: number) => {
          const total = session.durationSec || lengthSec;
          const done = total
            ? Math.min(100, Math.round((startSec * 100 + lengthSec * percent) / total))
            : percent;
          progress(`Transcribing · ${done}%`);
        },
      };
      const job =
        typeof input === 'string'
          ? context.transcribe(input, options)
          : context.transcribeData(input, options);
      const cancel = () => {
        void job.stop().catch(() => {});
      };
      signal.addEventListener('abort', cancel);
      const result = await job.promise.finally(() => signal.removeEventListener('abort', cancel));
      signal.throwIfAborted();
      if (result.isAborted) throw new Error('Transcription interrupted.');
      for (const { t0, t1, text } of result.segments) {
        if (!text.trim()) continue;
        segments.push({
          id: String(segments.length),
          timestampSec: startSec + t0 / 100,
          endSec: startSec + t1 / 100,
          text: text.trim(),
        });
      }
    }

    if (session.kind === 'live') {
      await recognize(session.audioPath, 0, session.durationSec);
    } else {
      // Decode only a window at a time. Awaiting each job applies backpressure
      // to the native decoder so long interviews don't fill the JS heap.
      const { streamAudioData } = await import('@siteed/audio-studio');
      const result = await streamAudioData(
        {
          fileUri: session.audioPath,
          targetSampleRate: sampleRate,
          channels: 1,
          chunkDurationMs: 30000,
          maxBufferedChunks: 2,
          signal,
        },
        {
          async onChunk({ samples, startSample, channels, sampleRate: rate }) {
            if (!samples.length) return;
            if (channels !== 1 || rate !== sampleRate)
              throw new Error('Could not convert this audio to 16 kHz mono.');
            const pcm = new Int16Array(samples.length);
            for (let i = 0; i < samples.length; i++) {
              pcm[i] = Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32768)));
            }
            await recognize(pcm.buffer, startSample / sampleRate, samples.length / sampleRate);
          },
        },
      );
      signal.throwIfAborted();
      if (result.cancelled) throw new Error('Transcription interrupted.');
      if (!result.samples)
        throw new Error('Could not decode this file. Try a different audio format.');
    }
    return segments;
  } finally {
    await context.release();
  }
}
