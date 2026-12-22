import { reducedMotion } from './motion';

/**
 * Everything in tokens.css, soft.css and layout.css that differs between dark and light. A
 * color missing here still works, but it jumps instead of gliding.
 */
const COLORS = [
  '--bg-sidebar', '--bg-canvas', '--bg-elevated', '--bg-hover', '--bg-hover-raised',
  '--bg-active', '--bg-popover', '--bg-scrim',
  '--border-subtle', '--border-strong',
  '--text-primary', '--text-secondary', '--text-tertiary', '--text-draft',
  '--accent-frost', '--accent-frost-soft', '--accent-ink',
  '--accent-record', '--accent-record-hover', '--accent-record-soft',
  '--selection',
  '--shadow-popover-far', '--shadow-popover-near', '--shadow-dock-far', '--shadow-dock-near',
  '--groove', '--raised', '--knob', '--edge-light', '--shade', '--shade-groove',
  '--bg-hover-desk', '--bg-active-desk', '--groove-desk',
];
const NUMBERS = ['--glow-strength'];

/**
 * In dark mode these are thin layers that let the surface below show through; in
 * light mode they are bright. Halfway, they would shine on a surface that is
 * already getting dark. So they are only bright while the surface is light.
 */
const THIN_IN_DARK = ['--groove', '--groove-desk', '--edge-light', '--glow-strength'];
const THIN_PART = 0.7; // of the way that they are thin

// To the browser, a CSS variable is just text. Only when it knows that a
// variable holds a color can it work out the colors in between.
const register = (name: string, syntax: string, initialValue: string) => {
  try {
    CSS.registerProperty({ name, syntax, inherits: true, initialValue });
  } catch {
    // Registered already: the dev server ran this file again after a change.
  }
};
for (const name of COLORS) register(name, '<color>', 'transparent');
for (const name of NUMBERS) register(name, '<number>', '0');

function currentValues(root: HTMLElement): Keyframe {
  const style = getComputedStyle(root);
  return Object.fromEntries(
    [...COLORS, ...NUMBERS].map((name) => [name, style.getPropertyValue(name)]),
  );
}

let running: Animation | null = null;

/**
 * Switches the page to the dark or light colors. With `glide`, every color
 * moves there at the same pace, and the page stays usable meanwhile.
 */
export function switchTheme(theme: 'dark' | 'light', glide: boolean) {
  const root = document.documentElement;
  if (root.dataset.theme === theme) return;
  if (!glide) {
    root.dataset.theme = theme;
    return;
  }

  const before = currentValues(root); // halfway, if it is still changing
  running?.cancel();
  root.dataset.theme = theme;
  const after = currentValues(root);
  const dark = theme === 'dark' ? after : before;
  const thin: Keyframe = { offset: theme === 'dark' ? 1 - THIN_PART : THIN_PART };
  for (const name of THIN_IN_DARK) thin[name] = dark[name];
  const animation = root.animate([before, thin, after], {
    duration: reducedMotion() ? 160 : 320,
    easing: 'ease-in-out',
  });
  running = animation;

  // Many buttons and rows fade by themselves when their color changes, for
  // hovering. Here they would trail behind, so motion.css turns that off.
  root.setAttribute('data-theme-gliding', '');
  animation.onfinish = () => {
    root.removeAttribute('data-theme-gliding');
    running = null;
  };
}
