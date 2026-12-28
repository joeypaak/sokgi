import { useEffect, useRef, useState } from 'react';
import { useLang } from '@rspress/core/runtime';
import { Pause, Play } from 'lucide-react';

function useSiteTheme(): 'light' | 'dark' {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setDark(root.classList.contains('rp-dark'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return dark ? 'dark' : 'light';
}

export function AppShot({
  name,
  alt,
  caption,
}: {
  name: string;
  alt: string;
  caption?: string;
}) {
  const lang = useLang() === 'ko' ? 'ko' : 'en';

  return (
    <figure className="app-frame">
      <div className="app-frame-stage">
        <div className="app-window">
          <img
            className="media-light"
            src={`/media/${name}-${lang}-light.png`}
            alt={alt}
            loading="lazy"
          />
          <img
            className="media-dark"
            src={`/media/${name}-${lang}-dark.png`}
            alt={alt}
            loading="lazy"
          />
        </div>
      </div>
      {caption && <figcaption className="app-frame-caption">{caption}</figcaption>}
    </figure>
  );
}

export function AppClip({
  name,
  alt,
  caption,
  variant = 'doc',
}: {
  name: string;
  alt: string;
  caption?: string;
  variant?: 'doc' | 'hero';
}) {
  const lang = useLang() === 'ko' ? 'ko' : 'en';
  const theme = useSiteTheme();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(true);

  const src = `/media/${name}-${lang}-${theme}.mp4`;
  const poster = `/media/${name}-${lang}-${theme}-poster.png`;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      video.pause();
      setPlaying(false);
      return;
    }
    video.play().then(
      () => setPlaying(true),
      () => setPlaying(false),
    );
  }, [src]);

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().then(
        () => setPlaying(true),
        () => setPlaying(false),
      );
    } else {
      video.pause();
      setPlaying(false);
    }
  };

  const pauseLabel = lang === 'ko' ? '일시정지' : 'Pause preview';
  const playLabel = lang === 'ko' ? '재생' : 'Play preview';

  return (
    <figure className={`app-frame ${variant === 'hero' ? 'app-frame--hero' : ''}`}>
      <div className="app-frame-stage">
        <div className="app-window">
          <video
            key={src}
            ref={videoRef}
            src={src}
            poster={poster}
            aria-label={alt}
            autoPlay
            loop
            muted
            playsInline
          />
          <button
            type="button"
            className="app-clip-toggle"
            onClick={toggle}
            aria-label={playing ? pauseLabel : playLabel}
            title={playing ? pauseLabel : playLabel}
          >
            {playing ? <Pause size={14} strokeWidth={2.2} /> : <Play size={14} strokeWidth={2.2} />}
          </button>
        </div>
      </div>
      {caption && <figcaption className="app-frame-caption">{caption}</figcaption>}
    </figure>
  );
}
