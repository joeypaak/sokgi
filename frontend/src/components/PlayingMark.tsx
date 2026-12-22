import { useLayoutEffect, useRef } from 'react';
import { reducedMotion } from '../lib/motion';

/**
 * The highlight behind the line that is playing. The line itself only has the
 * class is-playing: a background can't move from one line to another, but this
 * one box can. `line` is the id of that line, or null when nothing plays.
 */
export function PlayingMark({ line }: { line: string | null }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const mark = ref.current!;
    const column = mark.parentElement!;
    const row = column.querySelector('.transcript-row.is-playing');
    if (!line || !row) {
      mark.classList.remove('is-shown'); // It fades out where it is.
      return;
    }

    // Where the line is in the column, in whole pixels of the screen. In
    // between them, the edges would look blurry.
    const measure = () => {
      const from = column.getBoundingClientRect();
      const to = row.getBoundingClientRect();
      const whole = (n: number) => Math.round(n * devicePixelRatio) / devicePixelRatio;
      const top = whole(to.top - from.top);
      return {
        transform: `translate(${whole(to.left - from.left)}px, ${top}px)`,
        width: `${whole(to.width)}px`,
        height: `${whole(to.bottom - from.top) - top}px`,
      };
    };
    const jump = () => {
      mark.style.transition = 'none';
      Object.assign(mark.style, measure());
      mark.getBoundingClientRect(); // Makes the browser apply it right now.
      mark.style.transition = '';
    };

    // It glides to a line nearby. When it wasn't there yet, or has to go
    // further than one screen, it fades in at the new place.
    const distance = Math.abs(row.getBoundingClientRect().top - mark.getBoundingClientRect().top);
    const near = distance < column.parentElement!.clientHeight;
    if (mark.classList.contains('is-shown') && near) {
      if (reducedMotion()) jump();
      else Object.assign(mark.style, measure());
    } else {
      mark.classList.remove('is-shown');
      jump();
      mark.classList.add('is-shown');
    }

    // When the lines themselves move, because the window or the text size
    // changes, it stays on its line. The first call comes without a change.
    let last = JSON.stringify(measure());
    const observer = new ResizeObserver(() => {
      const now = JSON.stringify(measure());
      if (now !== last) jump();
      last = now;
    });
    observer.observe(column);
    observer.observe(row);
    return () => observer.disconnect();
  }, [line]);

  return <div ref={ref} className="playing-mark" aria-hidden="true" />;
}
