import { type CSSProperties, type MouseEvent, useEffect, useRef, useState } from 'react';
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

type BurstStar = {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  size: number;
  rot: number;
  delay: number;
  color: string;
  shape: 'four' | 'five';
};

const STAR_COLORS = ['var(--star-coral)', 'var(--star-amber)', 'var(--star-sage)', 'var(--star-ink)'];

function HeroWordmark({ text }: { text: string }) {
  const [stars, setStars] = useState<BurstStar[]>([]);
  const [bouncing, setBouncing] = useState(false);
  const nextId = useRef(0);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      for (const timer of timers.current) window.clearTimeout(timer);
    };
  }, []);

  const triggerBurst = (event: MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const hasPointer = event.clientX !== 0 || event.clientY !== 0;
    const originX = hasPointer ? event.clientX - rect.left : rect.width / 2;
    const originY = hasPointer ? event.clientY - rect.top : rect.height / 2;

    setBouncing(false);
    window.requestAnimationFrame(() => setBouncing(true));

    const count = 10;
    const batch: BurstStar[] = Array.from({ length: count }, (_, idx) => {
      const baseAngle = (Math.PI * 2 * idx) / count;
      const angle = baseAngle + (Math.random() - 0.5) * 0.45;
      const distance = 58 + Math.random() * 58;
      const spreadX = (Math.random() - 0.5) * Math.min(rect.width * 0.55, 110);
      const spreadY = (Math.random() - 0.5) * rect.height * 0.35;
      return {
        id: ++nextId.current,
        x: originX + spreadX * 0.55,
        y: originY + spreadY * 0.55,
        dx: Math.cos(angle) * distance,
        dy: Math.sin(angle) * distance - 12,
        size: 13 + Math.random() * 11,
        rot: (Math.random() > 0.5 ? 1 : -1) * (95 + Math.random() * 150),
        delay: Math.random() * 55,
        color: STAR_COLORS[idx % STAR_COLORS.length],
        shape: idx % 2 === 0 ? 'four' : 'five',
      };
    });

    setStars(prev => [...prev.slice(-24), ...batch]);
    const ids = new Set(batch.map(star => star.id));
    const timer = window.setTimeout(() => {
      setStars(prev => prev.filter(star => !ids.has(star.id)));
      timers.current = timers.current.filter(item => item !== timer);
    }, 860);
    timers.current.push(timer);
  };

  return (
    <h1 className="hero-title">
      <button
        type="button"
        className="hero-wordmark"
        aria-label={text}
        onClick={triggerBurst}
      >
        <span
          className={bouncing ? 'hero-wordmark-bounce is-bouncing' : 'hero-wordmark-bounce'}
          aria-hidden="true"
          onAnimationEnd={() => setBouncing(false)}
        >
          {Array.from(text).map((char, idx) => (
            <span
              key={`${text}-${idx}`}
              className="hero-letter"
              style={{ '--i': idx } as CSSProperties}
            >
              {char}
            </span>
          ))}
        </span>
        <span className="hero-stars" aria-hidden="true">
          {stars.map(star => (
            <svg
              key={star.id}
              className="hero-star"
              viewBox="0 0 24 24"
              style={{
                left: `${star.x}px`,
                top: `${star.y}px`,
                width: `${star.size}px`,
                height: `${star.size}px`,
                color: star.color,
                '--dx': `${star.dx.toFixed(1)}px`,
                '--dy': `${star.dy.toFixed(1)}px`,
                '--rot': `${star.rot.toFixed(0)}deg`,
                '--delay': `${star.delay.toFixed(0)}ms`,
              } as CSSProperties}
            >
              {star.shape === 'four' ? (
                <path
                  fill="currentColor"
                  d="M12 2c1.1 6.1 3.9 8.9 10 10-6.1 1.1-8.9 3.9-10 10-1.1-6.1-3.9-8.9-10-10 6.1-1.1 8.9-3.9 10-10Z"
                />
              ) : (
                <path
                  fill="currentColor"
                  d="M12 2.2c.6 0 1.2.4 1.5 1l2.1 4.4 4.8.7c.7.1 1.2.6 1.3 1.3.1.7-.1 1.3-.6 1.7l-3.5 3.4.8 4.8c.1.7-.2 1.3-.7 1.7-.6.4-1.3.4-1.9.1L12 19l-4.3 2.3c-.6.3-1.3.3-1.9-.1-.5-.4-.8-1-.7-1.7l.8-4.8-3.5-3.4c-.5-.4-.7-1-.6-1.7.1-.7.6-1.2 1.3-1.3l4.8-.7L10.5 3.2c.3-.6.9-1 1.5-1Z"
                />
              )}
            </svg>
          ))}
        </span>
      </button>
    </h1>
  );
}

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
          <HeroWordmark text={ko ? '속기' : 'SOKGI'} />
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
