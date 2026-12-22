import { useLayoutEffect, useRef } from 'react';
import { restingRect } from '../lib/gentleScroll';
import { reducedMotion } from '../lib/motion';

// Space between two lines, in px. With a speaker's name in between it is about 75.
const MAX_GAP = 90;

/**
 * The highlight behind the line that is playing. The line itself only has the
 * class is-playing: a background can't move from one line to another, but this
 * one box can. `line` is the id of that line, or null when nothing plays, and
 * `text` what it says, or null while it is being edited.
 */
export function PlayingMark({ line, text }: { line: string | null; text: string | null }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const mark = ref.current!;
    const column = mark.parentElement!;
    const row = column.querySelector<HTMLElement>('.transcript-row.is-playing');
    if (!line || !row) {
      mark.classList.remove('is-shown'); // It fades out where it is.
      return;
    }

    // Its words end where the longest of its lines on screen ends. The text box
    // of an edit is as wide as the row.
    const words = row.querySelector('.transcript-text');
    const endOfWords = () => {
      if (!words) return Infinity;
      const range = document.createRange();
      range.selectNodeContents(words);
      return Math.max(...[...range.getClientRects()].map((r) => r.right));
    };

    // Where to be in the column, in whole pixels of the screen. In between them,
    // the edges would look blurry. There is as much room after the words as the
    // row has before them.
    const measure = () => {
      const from = column.getBoundingClientRect();
      const to = restingRect(row);
      const right = Math.min(to.right, endOfWords() + parseFloat(getComputedStyle(row).paddingRight));
      const px = (n: number) => `${Math.round(n * devicePixelRatio) / devicePixelRatio}px`;
      return {
        left: px(to.left - from.left),
        width: px(right - to.left),
        top: px(to.top - from.top),
        bottom: px(from.bottom - to.bottom),
      };
    };
    const jump = () => {
      mark.style.transition = 'none';
      Object.assign(mark.style, measure());
      mark.getBoundingClientRect(); // Makes the browser apply it right now.
      mark.style.transition = '';
    };

    // It moves to a line nearby. When it wasn't there yet, or has to go further
    // than one screen, it fades in at the new place.
    const place = measure();
    const way = parseFloat(place.top) - mark.offsetTop;
    if (mark.classList.contains('is-shown') && Math.abs(way) < column.parentElement!.clientHeight) {
      if (reducedMotion()) {
        jump();
      } else {
        // To the line above or below, the front edge goes first and the back
        // edge follows (see motion.css). Further away that would paint many
        // lines at once, so there both edges move together.
        const gap = way > 0 ? way - mark.offsetHeight : -way - row.clientHeight;
        mark.dataset.going = gap > MAX_GAP ? 'far' : way > 0 ? 'down' : 'up';
        mark.dataset.width = parseFloat(place.width) > mark.offsetWidth ? 'grows' : 'shrinks';
        Object.assign(mark.style, place);
      }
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
    if (words) observer.observe(words);
    return () => observer.disconnect();
  }, [line, text]);

  return <div ref={ref} className="playing-mark" aria-hidden="true" />;
}
