import { linux } from './linux/platform';
import { macos } from './macos/platform';
import { windows } from './windows/platform';

export const isWindows = /Windows/.test(navigator.userAgent);
export const isMac = !isWindows && /Macintosh|Mac OS X/.test(navigator.userAgent);
export const platform = isWindows ? windows : isMac ? macos : linux;

export function shortcut(label: string) {
  return isMac ? label : label.replace('⌘', `${platform.modifier}+`).replace('⇧', `${platform.shift}+`);
}
