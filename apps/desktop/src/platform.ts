import { macos } from './macos/platform';
import { windows } from './windows/platform';

export const isWindows = /Windows/.test(navigator.userAgent);
export const platform = isWindows ? windows : macos;

export function shortcut(label: string) {
  return isWindows ? label.replace('⌘', `${platform.modifier}+`).replace('⇧', `${platform.shift}+`) : label;
}
