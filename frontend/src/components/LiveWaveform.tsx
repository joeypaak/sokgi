import { useEffect, useRef } from 'react';

// A tiny pub/sub "bus" for microphone peaks. Go sends ~12 level events a
// second; pushing them through React state would re-render the whole app,
// so the waveform reads them straight from here and draws on a <canvas>.
type Listener = (peaks: number[]) => void;
const listeners = new Set<Listener>();

export function pushPeaks(peaks: number[] | null | undefined, level: number) {
  const values = peaks && peaks.length > 0 ? peaks : [level];
  for (const l of listeners) l(values);
}

const BAR_COUNT = 36;

/** A scrolling bar waveform of the last ~2.5 seconds of microphone level. */
export function LiveWaveform({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bars: number[] = new Array(BAR_COUNT).fill(0);
    let dirty = true;
    let frame = 0;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const onPeaks: Listener = (peaks) => {
      for (const p of peaks) {
        // Speech RMS sits around 0.02–0.2; a square-root curve makes quiet
        // speech visible without loud speech hitting the ceiling.
        bars.push(Math.min(1, Math.sqrt(Math.max(0, p)) * 2.2));
        bars.shift();
      }
      dirty = true;
    };
    listeners.add(onPeaks);

    const draw = () => {
      frame = requestAnimationFrame(draw);
      if (!dirty) return;
      dirty = false;
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== w * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = getComputedStyle(canvas).color;
      const gap = 2;
      const bw = (w - gap * (BAR_COUNT - 1)) / BAR_COUNT;
      bars.forEach((v, i) => {
        const level = reduceMotion ? Math.max(...bars.slice(-4)) : v;
        const bh = Math.max(2, level * h);
        // Older bars fade out toward the left, like ink drying.
        ctx.globalAlpha = 0.28 + 0.72 * (i / (BAR_COUNT - 1));
        const x = i * (bw + gap);
        const y = (h - bh) / 2;
        ctx.beginPath();
        ctx.roundRect(x, y, bw, bh, bw / 2);
        ctx.fill();
      });
    };
    draw();

    return () => {
      cancelAnimationFrame(frame);
      listeners.delete(onPeaks);
    };
  }, []);

  return <canvas ref={canvasRef} className={className ?? 'live-waveform'} aria-hidden="true" />;
}
