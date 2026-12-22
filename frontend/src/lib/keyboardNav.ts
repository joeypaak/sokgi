/**
 * Decides when the focus ring (the blue outline) is visible.
 *
 * Browsers have :focus-visible for this, but it also turns on when the app
 * itself moves focus, for example to the first tab when Settings opens. So
 * we keep our own flag: <html data-keyboard-nav> is set once the person moves
 * around with Tab or the arrow keys, and removed as soon as they click.
 * The CSS that uses it is at the top of styles/app.css.
 */
const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

export function trackKeyboardNav() {
  const root = document.documentElement;

  // `true` (capture) = run before any other handler, so the flag is already
  // right when a click or key press makes something else take focus.
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.metaKey || e.ctrlKey) return; // a shortcut, not moving around
      // Option+Tab counts too: on a Mac it reaches buttons that Tab may skip.
      if (e.key === 'Tab' || (!e.altKey && ARROWS.includes(e.key) && movesFocus(e.target))) {
        root.dataset.keyboardNav = '';
      }
    },
    true,
  );
  window.addEventListener('pointerdown', () => delete root.dataset.keyboardNav, true);
}

/** Arrows move between controls, except in text (they move the caret) or
 *  when nothing is focused (they skip through the audio). */
function movesFocus(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target !== document.body &&
    !target.matches('textarea, input:not([type="range"])')
  );
}
