const macos = {
  device: 'Mac',
  fileManager: 'Finder',
  modifier: '⌘',
  shift: '⇧',
};
const windows = {
  device: 'PC',
  fileManager: 'File Explorer',
  modifier: 'Ctrl',
  shift: 'Shift',
};
const linux = {
  device: 'computer',
  fileManager: 'Files',
  modifier: 'Ctrl',
  shift: 'Shift',
};

export const isWindows = /Windows/.test(navigator.userAgent);
export const isMac = !isWindows && /Macintosh|Mac OS X/.test(navigator.userAgent);
export const platform = isWindows ? windows : isMac ? macos : linux;

export function shortcut(label: string) {
  return isMac ? label : label.replace('⌘', `${platform.modifier}+`).replace('⇧', `${platform.shift}+`);
}
