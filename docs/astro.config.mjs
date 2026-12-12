// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

export default defineConfig({
  site: 'https://sokgi.paak.sh',
  integrations: [
    starlight({
      title: 'Sokgi',
      description:
        'Local-first live transcription for macOS powered by Tauri v2 and transcribe.cpp.',
      logo: {
        light: './src/assets/sokgi-symbol-mono-dark.svg',
        dark: './src/assets/sokgi-symbol-mono-light.svg',
        alt: 'Sokgi',
      },
      head: [
        {
          tag: 'link',
          attrs: {
            rel: 'icon',
            href: '/favicon-light.svg',
            type: 'image/svg+xml',
            media: '(prefers-color-scheme: light)',
          },
        },
        {
          tag: 'link',
          attrs: {
            rel: 'icon',
            href: '/favicon-dark.svg',
            type: 'image/svg+xml',
            media: '(prefers-color-scheme: dark)',
          },
        },
        {
          tag: 'link',
          attrs: {
            rel: 'icon',
            href: '/favicon-light-32.png',
            type: 'image/png',
            sizes: '32x32',
            media: '(prefers-color-scheme: light)',
          },
        },
        {
          tag: 'link',
          attrs: {
            rel: 'icon',
            href: '/favicon-dark-32.png',
            type: 'image/png',
            sizes: '32x32',
            media: '(prefers-color-scheme: dark)',
          },
        },
        {
          tag: 'link',
          attrs: {
            rel: 'apple-touch-icon',
            href: '/apple-touch-icon.png',
          },
        },
        {
          tag: 'meta',
          attrs: {
            property: 'og:image',
            content: 'https://sokgi.paak.sh/og.png',
          },
        },
        {
          tag: 'meta',
          attrs: {
            property: 'og:image:type',
            content: 'image/png',
          },
        },
        {
          tag: 'meta',
          attrs: {
            property: 'og:image:width',
            content: '1200',
          },
        },
        {
          tag: 'meta',
          attrs: {
            property: 'og:image:height',
            content: '630',
          },
        },
        {
          tag: 'meta',
          attrs: {
            property: 'og:image:alt',
            content: 'Sokgi — Local-first live transcription for macOS',
          },
        },
        {
          tag: 'meta',
          attrs: {
            name: 'twitter:image',
            content: 'https://sokgi.paak.sh/og.png',
          },
        },
        {
          tag: 'meta',
          attrs: {
            name: 'twitter:image:alt',
            content: 'Sokgi — Local-first live transcription for macOS',
          },
        },
      ],
      customCss: ['./src/styles/nord.css'],
      sidebar: [
        {
          label: 'Tutorials',
          items: [
            { label: 'Your First Live Session', slug: 'tutorials/first-live-session' },
          ],
        },
        {
          label: 'How-to Guides',
          items: [
            { label: 'Capture System Audio on macOS', slug: 'guides/system-audio-macos' },
            { label: 'Transcribe Local Audio Files', slug: 'guides/transcribe-audio-files' },
            { label: 'Manage GGUF Models', slug: 'guides/models-and-gguf' },
            { label: 'Choose a Saved Audio Format', slug: 'guides/audio-formats' },
          ],
        },
        {
          label: 'Reference',
          items: [
            { label: 'Keyboard Shortcuts', slug: 'reference/keyboard-shortcuts' },
            { label: 'Tauri IPC Commands & Events', slug: 'reference/tauri-commands' },
            { label: 'Local Data & SQLite Schema', slug: 'reference/data-storage' },
          ],
        },
        {
          label: 'Explanation',
          items: [
            { label: 'Local-First Architecture', slug: 'explanation/architecture' },
            { label: 'Clean vs. Verbatim Mode', slug: 'explanation/clean-vs-verbatim' },
          ],
        },
      ],
    }),
  ],
});
