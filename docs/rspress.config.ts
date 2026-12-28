import { defineConfig } from '@rspress/core';
import { sections } from './navigation';

const locales = [
  { lang: 'en', label: 'English' },
  { lang: 'ko', label: '한국어', description: '컴퓨터에서 오디오를 녹음하고 텍스트로 변환하는 방법을 알아보세요.' },
];

export default defineConfig({
  root: 'src',
  outDir: 'dist',
  siteOrigin: 'https://sokgi.paak.sh',
  title: 'Sokgi',
  description: 'Record and transcribe audio on your computer with Sokgi.',
  logoText: 'SOKGI',
  icon: '/favicon.svg',
  head: [
    ['link', { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }],
    ['meta', { property: 'og:image', content: 'https://sokgi.paak.sh/og-v2.png' }],
    ['meta', { property: 'og:image:width', content: '1200' }],
    ['meta', { property: 'og:image:height', content: '630' }],
    ['meta', { property: 'og:image:alt', content: 'Sokgi — Local-first live transcription for Mac and Windows' }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
    ['meta', { name: 'twitter:image', content: 'https://sokgi.paak.sh/og-v2.png' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.googleapis.com' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' }],
    ['link', { rel: 'preconnect', href: 'https://cdn.jsdelivr.net', crossorigin: '' }],
    [
      'link',
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Bagel+Fat+One&family=Orbit&display=swap',
      },
    ],
  ],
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
