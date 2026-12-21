/** Which updater platform keys a release asset serves, from its file name. */

export type Os = 'darwin' | 'linux' | 'windows';
export type Arch = 'aarch64' | 'x86_64';
export type Installer = 'app' | 'appimage' | 'deb' | 'rpm' | 'nsis';

export interface UpdaterAsset {
  os: Os;
  arch: Arch;
  installer: Installer;
}

const PATTERNS: Array<[RegExp, Os, Installer, Record<string, Arch>]> = [
  [/_(aarch64|x64)\.app\.tar\.gz$/, 'darwin', 'app', { aarch64: 'aarch64', x64: 'x86_64' }],
  [/_(aarch64|amd64)\.AppImage$/, 'linux', 'appimage', { aarch64: 'aarch64', amd64: 'x86_64' }],
  [/_(arm64|amd64)\.deb$/, 'linux', 'deb', { arm64: 'aarch64', amd64: 'x86_64' }],
  [/\.(aarch64|x86_64)\.rpm$/, 'linux', 'rpm', { aarch64: 'aarch64', x86_64: 'x86_64' }],
  [/_(arm64|x64)-setup\.exe$/, 'windows', 'nsis', { arm64: 'aarch64', x64: 'x86_64' }],
];

/** The updater asset a file is, or null for files the updater does not use (.dmg, .sig). */
export function classify(name: string): UpdaterAsset | null {
  for (const [pattern, os, installer, arches] of PATTERNS) {
    const match = pattern.exec(name);
    if (match) return { os, arch: arches[match[1]], installer };
  }
  return null;
}

/**
 * The installer an OS/arch falls back to when the running app does not say how
 * it was installed. Linux defaults to the AppImage, the format the updater has
 * supported longest.
 */
export const DEFAULT_INSTALLER: Record<Os, Installer> = {
  darwin: 'app',
  linux: 'appimage',
  windows: 'nsis',
};

export function platformKeys({ os, arch, installer }: UpdaterAsset): string[] {
  const keys = [`${os}-${arch}-${installer}`];
  if (DEFAULT_INSTALLER[os] === installer) keys.push(`${os}-${arch}`);
  return keys;
}
