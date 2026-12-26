export function isSupportedAudioPath(filePath: string, extensions: readonly string[]): boolean {
  const dot = filePath.lastIndexOf('.');
  if (dot < 0) return false;
  const ext = filePath.slice(dot + 1).toLowerCase();
  return extensions.includes(ext);
}
