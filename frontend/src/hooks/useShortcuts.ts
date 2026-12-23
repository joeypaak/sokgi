import { useEffect, useEffectEvent } from 'react';
import type { SettingsTab } from '../components/SettingsModal';
import type { AppMode } from '../domain/session';
import { closePopups, isPopupOpen, togglePopup } from '../lib/popups';
import type { Playback } from './usePlayback';

interface ShortcutActions {
  /** The introduction covers everything they could act on. */
  off: boolean;
  createNew: () => void;
  goBack: () => void;
  goForward: () => void;
  openMode: (mode: AppMode) => void;
  toggleLeftSidebar: () => void;
  toggleRightSidebar: () => void;
  toggleRecording: () => void;
  openSettings: (tab: SettingsTab) => void;
  canExport: boolean;
  playback: Playback;
}

const INTERACTIVE = ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'];

/** Keys pressed here belong to the element: typing, or pressing a button. */
const isInteractive = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (INTERACTIVE.includes(target.tagName) || target.isContentEditable);

/** The progress bar is an <input> too, but Space does nothing in it. */
const isSlider = (target: EventTarget | null) =>
  target instanceof HTMLInputElement && target.type === 'range';

/** What a key with ⌘ (or Ctrl) does. undefined: it isn't one of ours. */
function commandFor(e: KeyboardEvent, actions: ShortcutActions): (() => void) | undefined {
  const key = e.key.toLowerCase();
  if (key === 'k') return () => togglePopup('search');
  if (key === 'n') return actions.createNew;
  if (key === '[') return actions.goBack;
  if (key === ']') return actions.goForward;
  if (e.shiftKey && (key === '\\' || key === '|')) return actions.toggleRightSidebar;
  if (!e.shiftKey && (key === 'b' || key === '\\')) return actions.toggleLeftSidebar;
  if (key === '1') return () => actions.openMode('live');
  if (key === '2') return () => actions.openMode('import');
  if (e.shiftKey && key === 'r') return actions.toggleRecording;
  if (!e.shiftKey && key === 'e' && actions.canExport) return () => togglePopup('export');
  if (key === ',') return () => actions.openSettings('general');
  if (key === '/') return () => actions.openSettings('shortcuts');
}

/** The same for the keys that play audio, which work without ⌘. */
function playbackFor(e: KeyboardEvent, playback: Playback): (() => void) | undefined {
  if (e.altKey || !playback.hasAudio || isPopupOpen()) return;
  if (isInteractive(e.target) && !(e.code === 'Space' && isSlider(e.target))) return;
  if (e.code === 'Space') return playback.toggle;
  if (e.key === 'ArrowLeft') return () => playback.skip(-5);
  if (e.key === 'ArrowRight') return () => playback.skip(5);
}

/** The keyboard shortcuts of the window. Settings lists them (SettingsModal.tsx). */
export function useShortcuts(actions: ShortcutActions) {
  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      closePopups({ cancelled: true });
      return;
    }
    if (actions.off) return;
    const run =
      e.metaKey || e.ctrlKey ? commandFor(e, actions) : playbackFor(e, actions.playback);
    if (!run) return;
    e.preventDefault();
    run();
  });

  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKeyDown(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
}
