// A tiny translation layer. Strings are keyed by their English text, so
// `t('New Session')` shows English when a translation is missing; nothing
// can break by forgetting a key. `{name}` placeholders are filled from vars.
import { useSyncExternalStore } from 'react';
import { ko } from './ko';
import { ja } from './ja';
import { zhHans } from './zh-Hans';

export type Locale = 'en' | 'ko' | 'ja' | 'zh-Hans';

export const LOCALES: { id: Locale; label: string; machine: boolean }[] = [
  { id: 'ko', label: '한국어', machine: false },
  { id: 'en', label: 'English', machine: false },
  { id: 'ja', label: '日本語', machine: true },
  { id: 'zh-Hans', label: '简体中文', machine: true },
];

const dictionaries: Record<Locale, Record<string, string>> = { en: {}, ko, ja, 'zh-Hans': zhHans };

/** Picks the UI language from the OS when the setting is "system". */
export function resolveLocale(pref: string | undefined): Locale {
  if (pref && pref !== 'system' && pref in dictionaries) return pref as Locale;
  for (const lang of navigator.languages ?? [navigator.language]) {
    const l = lang.toLowerCase();
    if (l.startsWith('ko')) return 'ko';
    if (l.startsWith('ja')) return 'ja';
    if (l.startsWith('zh')) return 'zh-Hans';
    if (l.startsWith('en')) return 'en';
  }
  return 'en';
}

let current: Locale = resolveLocale('system');
export const currentLocale = () => current;
const listeners = new Set<() => void>();

export function setLocale(locale: Locale) {
  if (locale === current) return;
  current = locale;
  document.documentElement.lang = locale;
  listeners.forEach((l) => l());
}

/** Translate outside React (toasts, helpers). */
export function t(en: string, vars?: Record<string, string | number>): string {
  let s = dictionaries[current][en] ?? en;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

/** Inside components: re-renders when the language changes. */
export function useT(): typeof t {
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
  return t;
}

/** The choices for the language of the app. */
export const languageChoices = () => [
  { value: 'system', text: t('Same as system') },
  ...LOCALES.map((l) => ({
    value: l.id as string,
    text: l.machine ? `${l.label} (${t('machine-translated')})` : l.label,
  })),
];
