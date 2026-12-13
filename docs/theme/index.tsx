import { useLang } from '@rspress/core/runtime';
import { ArrowRight, ArrowUpRight, AudioLines, FileAudio, Layers3 } from 'lucide-react';
import { Link } from '@rspress/core/theme-original';
import '@fontsource-variable/inter';
import { sections } from '../navigation';
import './site.css';

export * from '@rspress/core/theme-original';

const guides = [
  {
    koTitle: '온라인 회의 녹음',
    koDescription: '마이크나 Mac에서 재생되는 소리를 녹음하세요. 통화 중에는 두 소리를 함께 녹음할 수 있습니다.',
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
    koDescription: '음성 인식 모델을 다운로드하거나 가지고 있는 GGUF 파일을 불러오세요.',
    title: 'Manage models',
    description: 'Download a speech model or import a custom GGUF file.',
    href: '/guides/models-and-gguf/',
    Icon: Layers3,
  },
];

// Interpolate between two contours per ribbon. Crossings bunch the lines into crests.
function Signal() {
  return (
    <svg className="signal" viewBox="0 -32 1440 580" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="spectrum">
          <stop stopColor="#388bfa" />
          <stop offset=".19" stopColor="#7354fe" />
          <stop offset=".5" stopColor="#aa84ff" stopOpacity=".36" />
          <stop offset=".81" stopColor="#6755ff" />
          <stop offset="1" stopColor="#479dfa" />
        </linearGradient>
      </defs>
      <g stroke="url(#spectrum)" fill="none" strokeWidth="1">
        {Array.from({ length: 52 }, (_, i) => {
          const t = i / 51;
          return (
            <path key={i} opacity=".56" d={`M-10 ${172 + 220*t}
              C180 ${-90 + 700*t} 228 ${483 - 330*t} 405 ${412 - 34*t}
              S702 ${361 + 86*t} 888 ${407 - 9*t}
              S1110 ${460 - 430*t} 1250 ${249 + 122*t}
              S1400 ${180 + 200*t} 1450 ${114 + 200*t}`} />
          );
        })}
        {Array.from({ length: 34 }, (_, i) => {
          const t = i / 33;
          return (
            <path key={i} opacity=".32" d={`M-10 ${305 - 130*t}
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
          <>회의, 음성 메모, 오디오 파일을 텍스트로 바꾸세요.<br className="wide" /> 클라우드 없이 Mac에서 바로 처리합니다.</>
        ) : (
          <>Transcribe meetings, voice notes, and audio files<br className="wide" /> right on your Mac. No cloud required.</>
        )}</p>
        <div className="actions">
          <a href="https://github.com/joeypaak/sokgi/releases/latest">
            <svg aria-hidden="true" width="18" height="20" viewBox="0 0 24 24" fill="currentColor">
              <path d="M17.05 12.54c.03 3.55 3.11 4.73 3.15 4.75-.03.08-.49 1.69-1.62 3.35-.98 1.43-2 2.85-3.6 2.88-1.57.03-2.08-.93-3.88-.93s-2.37.9-3.86.96c-1.54.06-2.72-1.54-3.71-2.96C1.51 17.67.14 12.35 2.22 8.74c1.03-1.79 2.87-2.92 4.86-2.95 1.51-.03 2.95 1.02 3.88 1.02.92 0 2.66-1.26 4.49-1.07.77.03 2.92.31 4.3 2.34-.11.07-2.72 1.59-2.7 4.46zM14.1 3.81C14.92 2.82 15.47 1.45 15.32.08c-1.18.05-2.61.79-3.46 1.78-.76.88-1.42 2.27-1.24 3.61 1.31.1 2.65-.67 3.48-1.66z"/>
            </svg>
            {ko ? 'Mac용 다운로드' : 'Download for Mac'}
          </a>
          <Link href={prefix + '/tutorials/first-live-session/'}>{ko ? '시작하기' : 'Get started'} <ArrowRight size={17} /></Link>
        </div>
      </section>
      <section className="library">
        <h2>{ko ? '빠른 시작 가이드' : 'Quick guides'}</h2>
        <div className="guides">
          {guides.map(({ title, description, koTitle, koDescription, href, Icon }) => (
            <Link href={prefix + href} key={href}>
              <span><Icon size={23} strokeWidth={1.8} /></span>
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
