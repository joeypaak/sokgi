import { useEffect, useRef, useState } from 'react';
import type { Session } from '../domain/session';
import { backend, isNative } from '../lib/backend';
import { showError } from '../lib/errors';

const RATES = [1, 1.5, 2];

/** Plays the saved audio of the session on the page. */
export function usePlayback(session: Session | null) {
  const native = isNative();
  const ref = useRef<HTMLAudioElement>(null);
  const [source, setSource] = useState<{ id: string; path: string; version: number; url: string } | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState(1);
  /** Goes up when a recording ends: the file is still called the same then. */
  const [version, setVersion] = useState(0);
  const url = source && source.id === session?.id && source.path === session.audioPath && source.version === version
    ? source.url : null;

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(session?.durationSec ?? 0);
    setSource(null);
    if (!native || !session?.audioPath) return;
    const { id, audioPath } = session;
    let cancelled = false;
    backend
      .getPlayableAudioUrl(session.id)
      .then((url) => {
        if (cancelled || !url) return;
        setSource({ id, path: audioPath, version, url: `${url}${url.includes('?') ? '&' : '?'}v=${version}` });
      })
      .catch((err) => { if (!cancelled) showError(err); });
    return () => {
      cancelled = true;
    };
  }, [native, session?.id, session?.audioPath, version]);

  useEffect(() => {
    if (ref.current) ref.current.playbackRate = rate;
  }, [rate]);

  const play = (el: HTMLAudioElement) => void el.play().catch(() => {});

  /** Jumps to a second of the audio, and plays from there. */
  const seek = (sec: number) => {
    const el = ref.current;
    if (!el) return;
    const to = Math.max(0, Math.min(sec, Number.isFinite(el.duration) ? el.duration : sec));
    el.currentTime = to;
    setCurrentTime(to);
    if (el.paused) play(el);
  };

  return {
    hasAudio: Boolean(url),
    isPlaying,
    currentTime,
    duration,
    rate,
    seek,
    /** Jumps a few seconds ahead, or back if `by` is below 0. */
    skip: (by: number) => {
      if (ref.current) seek(Math.min(duration, ref.current.currentTime + by));
    },
    toggle: () => {
      const el = ref.current;
      if (!el) return;
      if (el.paused) play(el);
      else el.pause();
    },
    nextRate: () => setRate(RATES[(RATES.indexOf(rate) + 1) % RATES.length]),
    reload: () => setVersion((v) => v + 1),
    /** For the <audio> element, which App puts on the page. */
    audio: {
      ref,
      src: url ?? undefined,
      onPlay: () => setIsPlaying(true),
      onPause: () => setIsPlaying(false),
      onEnded: () => setIsPlaying(false),
      onLoadedMetadata: (e: React.SyntheticEvent<HTMLAudioElement>) => {
        const el = e.currentTarget;
        if (Number.isFinite(el.duration) && el.duration > 0) setDuration(el.duration);
        // A new file always starts at the default speed, 1x.
        el.playbackRate = rate;
      },
      onTimeUpdate: (e: React.SyntheticEvent<HTMLAudioElement>) =>
        setCurrentTime(e.currentTarget.currentTime),
    },
  };
}

export type Playback = ReturnType<typeof usePlayback>;
