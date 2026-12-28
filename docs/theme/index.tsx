import { useLang } from '@rspress/core/runtime';
import { ArrowRight, ArrowUpRight, AudioLines, Download, FileAudio, Layers3 } from 'lucide-react';
import {
  getCustomMDXComponent as originalGetCustomMDXComponent,
  Link,
} from '@rspress/core/theme-original';
import { sections } from '../navigation';
import { AppClip, AppShot } from './AppMedia';
import './site.css';

export * from '@rspress/core/theme-original';

export function getCustomMDXComponent() {
  return {
    ...originalGetCustomMDXComponent(),
    AppShot,
    AppClip,
  };
}

export function NavTitle() {
  const ko = useLang() === 'ko';

  return (
    <div className="rp-nav__title">
      <Link href={ko ? '/ko/' : '/'} className="rp-nav__title__link">
        <div className="rp-nav__title__logo">
          <img
            src="/favicon-light.svg"
            alt=""
            id="logo"
            className="rspress-logo rp-nav__title__logo-image rp-nav__title__logo-image--light"
          />
          <img
            src="/favicon-dark.svg"
            alt=""
            className="rspress-logo rp-nav__title__logo-image rp-nav__title__logo-image--dark"
          />
        </div>
        <span>{ko ? '속기' : 'SOKGI'}</span>
      </Link>
    </div>
  );
}

const guides = [
  {
    koTitle: '온라인 회의 녹음',
    koDescription: '마이크나 컴퓨터에서 재생되는 소리를 녹음하세요. 통화 중에는 두 소리를 함께 녹음할 수 있습니다.',
    title: 'Record a meeting',
    description: 'Capture your microphone, system audio, or both during a call.',
    href: '/guides/system-audio-macos/',
    Icon: AudioLines,
  },
  {
    koTitle: '오디오 파일 받아쓰기',
    koDescription: '녹음 파일을 텍스트로 변환한 뒤 내용을 편집하고 내보내세요.',
    title: 'Transcribe a file',
    description: 'Turn an existing recording into a transcript you can edit and export.',
    href: '/guides/transcribe-audio-files/',
    Icon: FileAudio,
  },
  {
    koTitle: '모델 관리',
    koDescription: '언어와 저장 공간에 맞는 음성 인식 모델을 고르세요.',
    title: 'Manage models',
    description: 'Pick the speech model that fits your language and disk space.',
    href: '/guides/models-and-gguf/',
    Icon: Layers3,
  },
];

export function HomeLayout() {
  const lang = useLang();
  const ko = lang === 'ko';
  const prefix = ko ? '/ko' : '';

  return (
    <main className="landing">
      <section className="intro">
        <div className="hero-preview">
          <AppClip
            name="live-recording"
            variant="hero"
            alt={ko
              ? 'Sokgi에서 말한 문장이 실시간으로 적히고 정돈되는 모습'
              : 'Sokgi transcribing live speech and settling lines into ink'}
          />
        </div>
        <div className="hero-copy">
          <h1>{ko ? '속기' : 'SOKGI'}</h1>
          <p>{ko
            ? '회의, 음성 메모, 오디오 파일을 텍스트로 바꾸세요. 클라우드 없이 내 컴퓨터에서 바로 처리합니다.'
            : 'Transcribe meetings, voice notes, and audio files right on your computer. No cloud required.'}</p>
          <div className="actions">
            <Link href={prefix + '/guides/install/'}>
              <Download size={18} aria-hidden="true" />
              {ko ? '다운로드' : 'Download'}
            </Link>
            <Link href={prefix + '/tutorials/first-live-session/'}>{ko ? '시작하기' : 'Get started'} <ArrowRight size={17} /></Link>
          </div>
        </div>
      </section>
      <section className="library">
        <h2>{ko ? '빠른 시작 가이드' : 'Quick guides'}</h2>
        <div className="guides">
          {guides.map(({ title, description, koTitle, koDescription, href, Icon }) => (
            <Link href={prefix + href} key={href}>
              <span><Icon size={23} strokeWidth={2} /></span>
              <ArrowUpRight className="corner" size={19} />
              <h3>{ko ? koTitle : title}</h3>
              <p>{ko ? koDescription : description}</p>
            </Link>
          ))}
        </div>
        <div className="resources">
          {sections(lang).map(({ text, items }) => (
            <section key={text}>
              <h2>{text}</h2>
              {items.filter(item => !guides.some(guide => prefix + guide.href === item.link))
                .map(item => (
                  <Link key={item.link} href={item.link}>{item.text}<ArrowRight size={16} /></Link>
                ))}
            </section>
          ))}
        </div>
      </section>
    </main>
  );
}
