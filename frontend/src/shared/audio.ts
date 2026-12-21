export const SUPPORTED_AUDIO_EXTENSIONS = [
  'wav',
  'mp3',
  'm4a',
  'flac',
  'ogg',
  'aac',
  'aif',
  'aiff',
  'caf',
  'mp4',
  'mov',
] as const;

export function isSupportedAudioPath(filePath: string): boolean {
  const dot = filePath.lastIndexOf('.');
  if (dot < 0) return false;
  const ext = filePath.slice(dot + 1).toLowerCase();
  return (SUPPORTED_AUDIO_EXTENSIONS as readonly string[]).includes(ext);
}
