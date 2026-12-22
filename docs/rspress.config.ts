import { defineConfig } from '@rspress/core';
import { sections } from './navigation';

const locales = [
  { lang: 'en', label: 'English' },
  { lang: 'ko', label: '한국어', description: 'macOS, Windows, Linux에서 오디오를 녹음하고 텍스트로 변환하는 방법을 알아보세요.' },
];

export default defineConfig({
  root: 'src',
  outDir: 'dist',
  siteOrigin: 'https://sokgi.paak.sh',
  title: 'Sokgi',
  description: 'Record and transcribe audio on macOS, Windows, and Linux with Sokgi.',
  logoText: 'Sokgi',
  logo: {
    light: '/sokgi-symbol-mono-dark.svg',
    dark: '/sokgi-symbol-mono-light.svg',
  },
  icon: '/favicon.svg',
  head: [['link', { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }]],
  lang: 'en',
  route: { localeRedirect: 'never' },
  locales,
  themeConfig: {
    socialLinks: [{ icon: 'github', link: 'https://github.com/joeypaak/sokgi' }],
    locales: locales.map(({ lang, label }) => {
      const groups = sections(lang);
      return {
        lang,
        label,
        nav: groups.map(({ text, items }) => ({
          text,
          link: items[0].link,
          position: 'left' as const,
          activeMatch: `^(${items.map(item => item.link.slice(0, -1)).join('|')})/?$`,
        })),
        // Keep published article URLs while scoping prev/next links to one audience.
        sidebar: Object.fromEntries(groups.flatMap(group =>
          group.items.map(item => [item.link, [group]]),
        )),
      };
    }),
  },
});
