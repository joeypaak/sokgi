import { useEffect, useRef, useState } from 'react';
import type { AppSettings } from '../domain/session';
import { resolveLocale, setLocale } from '../i18n';
import { applyMotion } from '../lib/motion';
import { startMouseLight } from '../lib/mouseLight';
import { switchTheme } from '../lib/theme';

const SYSTEM_DARK = window.matchMedia('(prefers-color-scheme: dark)');

/** Dark or light, as macOS (or Windows, or Linux) has it now. */
function useSystemTheme(): 'dark' | 'light' {
  const [dark, setDark] = useState(SYSTEM_DARK.matches);
  useEffect(() => {
    const onChange = (e: MediaQueryListEvent) => setDark(e.matches);
    SYSTEM_DARK.addEventListener('change', onChange);
    return () => SYSTEM_DARK.removeEventListener('change', onChange);
  }, []);
  return dark ? 'dark' : 'light';
}

/**
 * Applies the settings that change how the whole app looks. Most of them end up
 * as attributes of <html>, which the files in styles/ read.
 *
 * Returns the theme that is showing: "system" has become dark or light.
 */
export function useAppearance(settings: AppSettings, loaded: boolean): 'dark' | 'light' {
  const systemTheme = useSystemTheme();
  const theme = settings.theme === 'system' ? systemTheme : settings.theme;

  useEffect(() => {
    setLocale(resolveLocale(settings.uiLanguage));
  }, [settings.uiLanguage]);

  // The colors glide, but not while the app is starting and the saved theme has
  // only just been read.
  const canGlide = useRef(false);
  useEffect(() => {
    switchTheme(theme, canGlide.current);
    canGlide.current = loaded;
  }, [theme, loaded]);

  // Soft 3D also needs the light that follows the mouse. React calls the
  // returned function to stop it when the design changes.
  useEffect(() => {
    document.documentElement.setAttribute('data-design', settings.design);
    if (settings.design === 'soft') return startMouseLight();
  }, [settings.design]);

  useEffect(() => {
    document.documentElement.setAttribute('data-layout', settings.layout);
  }, [settings.layout]);

  useEffect(() => applyMotion(settings.animations), [settings.animations]);

  return theme;
}
