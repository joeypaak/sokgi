import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { backend, type WindowButton } from '../lib/backend';
import { closePopups } from '../lib/popups';
import { t } from '../i18n';

const ICONS: Record<WindowButton | 'restore', string> = {
  minimize: 'M0 5.5H10',
  maximize: 'M2 .5H8A1.5 1.5 0 0 1 9.5 2V8A1.5 1.5 0 0 1 8 9.5H2A1.5 1.5 0 0 1 .5 8V2A1.5 1.5 0 0 1 2 .5Z',
  restore:
    'M2 2.5H6A1.5 1.5 0 0 1 7.5 4V8A1.5 1.5 0 0 1 6 9.5H2A1.5 1.5 0 0 1 .5 8V4A1.5 1.5 0 0 1 2 2.5ZM2.6 .5H7A2.5 2.5 0 0 1 9.5 3V7.4',
  close: 'M.5 .5 9.5 9.5M9.5 .5 .5 9.5',
};

/**
 * Minimize, maximize and close on Windows, where Sokgi has no separate title
 * bar. In the app an invisible window lies on top of them and handles the mouse
 * (see internal/desktop/titlebar_windows.go), so Go tells us where it is.
 * The onClick handlers are for screen readers, and in case that window is missing.
 */
export function WindowButtons() {
  const [mouse, setMouse] = useState<{ button: WindowButton | ''; pressed: boolean }>();
  const [maximized, setMaximized] = useState(false);
  const [focused, setFocused] = useState(true);

  useEffect(() => {
    const off = backend.onWindowButtons(setMouse);
    // A menu closes when you click next to it. The page doesn't notice a click
    // on the bar, because that moves the window, so close it from here.
    const offBar = backend.onTitleBarPressed(() => closePopups({ keep: ['settings', 'search'] }));
    const update = () => void backend.isMaximized().then(setMaximized).catch(() => {});
    const focus = () => setFocused(true);
    const blur = () => setFocused(false);
    update();
    window.addEventListener('resize', update);
    window.addEventListener('focus', focus);
    window.addEventListener('blur', blur);
    return () => {
      void off.then((stop) => stop());
      void offBar.then((stop) => stop());
      window.removeEventListener('resize', update);
      window.removeEventListener('focus', focus);
      window.removeEventListener('blur', blur);
    };
  }, []);

  const button = (name: WindowButton, label: string) => (
    <button
      type="button"
      tabIndex={-1}
      aria-label={label}
      className={clsx(
        'window-button',
        `window-button--${name}`,
        mouse?.button === name && (mouse.pressed ? 'is-pressed' : 'is-hovered'),
      )}
      onClick={() => backend.windowButton(name)}
    >
      <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" aria-hidden="true">
        <path d={ICONS[name === 'maximize' && maximized ? 'restore' : name]} />
      </svg>
    </button>
  );

  return (
    <div className={clsx('window-buttons', !focused && 'is-inactive')}>
      {button('minimize', t('Minimize'))}
      {button('maximize', maximized ? t('Restore') : t('Maximize'))}
      {button('close', t('Close'))}
    </div>
  );
}
