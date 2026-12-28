import { useLang } from '@rspress/core/runtime';
import { ArrowRight, ArrowUpRight, AudioLines, Download, FileAudio, Layers3 } from 'lucide-react';
import {
  getCustomMDXComponent as originalGetCustomMDXComponent,
  Link,
} from '@rspress/core/theme-original';
import '@fontsource-variable/inter';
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

// Interpolate between two contours per ribbon. Crossings bunch the lines into crests.
function Signal() {
  return (
    <svg className="signal" viewBox="0 -32 1440 580" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="spectrum-a">
          <stop offset="0" stopColor="var(--wave-sky)" stopOpacity=".7" />
          <stop offset=".32" stopColor="var(--wave-cobalt)" stopOpacity=".85" />
          <stop offset=".68" stopColor="var(--wave-teal)" stopOpacity=".75" />
          <stop offset="1" stopColor="var(--wave-cobalt)" stopOpacity=".65" />
        </linearGradient>
        <linearGradient id="spectrum-b">
          <stop offset="0" stopColor="var(--wave-cobalt)" stopOpacity=".5" />
          <stop offset=".35" stopColor="var(--wave-coral)" stopOpacity=".72" />
          <stop offset=".7" stopColor="var(--wave-amber)" stopOpacity=".6" />
          <stop offset="1" stopColor="var(--wave-teal)" stopOpacity=".55" />
        </linearGradient>
      </defs>
      <g className="signal-ribbon signal-ribbon-a" stroke="url(#spectrum-a)" fill="none" strokeWidth="1.25">
        {Array.from({ length: 52 }, (_, i) => {
          const t = i / 51;
          return (
            <path key={i} opacity=".58" d={`M-10 ${172 + 220*t}
              C180 ${-90 + 700*t} 228 ${483 - 330*t} 405 ${412 - 34*t}
              S702 ${361 + 86*t} 888 ${407 - 9*t}
              S1110 ${460 - 430*t} 1250 ${249 + 122*t}
              S1400 ${180 + 200*t} 1450 ${114 + 200*t}`} />
          );
        })}
      </g>
      <g className="signal-ribbon signal-ribbon-b" stroke="url(#spectrum-b)" fill="none" strokeWidth="1.2">
        {Array.from({ length: 34 }, (_, i) => {
          const t = i / 33;
          return (
            <path key={i} opacity=".45" d={`M-10 ${305 - 130*t}
              C144 ${570 - 275*t} 242 ${135 + 338*t} 460 405
              S798 ${495 - 132*t} 991 403
              S1270 ${100 + 455*t} 1450 ${315 - 93*t}`} />
          );
        })}
      </g>
    </svg>
  );
}

export function HomeLayout() {
  const lang = useLang();
  const ko = lang === 'ko';
  const prefix = ko ? '/ko' : '';

  return (
    <main className="landing">
      <section className="intro">
        <Signal />
        <h1>
          <img className="hero-mark-light" src="/sokgi-symbol-mono-dark.svg" alt="Sokgi" />
          <img className="hero-mark-dark" src="/sokgi-symbol-mono-light.svg" alt="Sokgi" />
        </h1>
        <p>{ko ? (
          <>회의, 음성 메모, 오디오 파일을 텍스트로 바꾸세요.<br className="wide" /> 클라우드 없이 내 컴퓨터에서 바로 처리합니다.</>
        ) : (
          <>Transcribe meetings, voice notes, and audio files<br className="wide" /> right on your computer. No cloud required.</>
        )}</p>
        <div className="actions">
          <Link href={prefix + '/guides/install/'}>
            <Download size={18} aria-hidden="true" />
            {ko ? '다운로드' : 'Download'}
          </Link>
          <Link href={prefix + '/tutorials/first-live-session/'}>{ko ? '시작하기' : 'Get started'} <ArrowRight size={17} /></Link>
        </div>
        <div className="hero-preview">
          <AppClip
            name="live-recording"
            variant="hero"
            alt={ko
              ? 'Sokgi에서 말한 문장이 실시간으로 적히고 정돈되는 모습'
              : 'Sokgi transcribing live speech and settling lines into ink'}
          />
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
