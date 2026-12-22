import { reducedMotion } from './motion';

/** What gentleScroll has to remember until the next time. */
export interface Push {
  px: number;
  rows: Animation[];
}
export const NO_PUSH: Push = { px: 0, rows: [] };

/**
 * Scrolls the transcript to `top`. `from` is where it was, and `last` is what
 * this function returned the time before.
 *
 * The browser's own smooth scrolling starts over with every new word, which
 * looks jerky. Here the page scrolls at once, but the rows are pushed back by
 * the same distance, so that nothing seems to move. Then the push is let go
 * smoothly. The graphics chip does that part, so it stays smooth even while the
 * app is busy. Only the rows on screen are moved: with all of them, a long
 * transcript would freeze for a moment.
 */
export function gentleScroll(page: HTMLElement, top: number, from: number, last: Push): Push {
  // If it is still moving, continue from where it is right now.
  const progress = last.rows[0]?.effect?.getComputedTiming().progress ?? 1; // 1 = arrived
  let px = last.px * (1 - progress);
  last.rows.forEach((animation) => animation.cancel());
  page.scrollTop = top;
  px += page.scrollTop - from;
  if (Math.abs(px) < 0.5 || reducedMotion()) return NO_PUSH;

  // Coming from far away, only show the last part of the way.
  const most = page.clientHeight / 3;
  px = Math.max(-most, Math.min(most, px));
  return {
    px,
    rows: visibleRows(page, px).map((row) =>
      row.animate(
        { transform: [`translateY(${px}px)`, 'none'] },
        { duration: 500, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)' },
      ),
    ),
  };
}

/** The rows on screen, or about to be, when all rows are moved by `push`. The
    names of speakers stand between the rows, so they count as rows too. */
function visibleRows(page: HTMLElement, push: number): Element[] {
  const rows = page.querySelectorAll('.transcript-row, .speaker-head');
  // One more screen above and below, in case you scroll while they are moving.
  const box = page.getBoundingClientRect();
  const top = box.top - page.clientHeight;
  const bottom = box.bottom + page.clientHeight;
  const visible = [...page.querySelectorAll('.playing-mark')];
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i].getBoundingClientRect();
    if (row.top + push > bottom) continue;
    if (row.bottom + push < top) break;
    visible.push(rows[i]);
  }
  return visible;
}

/** How far the page can scroll. Not from scrollHeight: while the rows are
    pushed down, that is too large. */
export function endOf(page: HTMLElement): number {
  const content = page.firstElementChild as HTMLElement;
  const { paddingTop, paddingBottom } = getComputedStyle(page);
  const height = parseFloat(paddingTop) + content.offsetHeight + parseFloat(paddingBottom);
  return Math.max(0, height - page.clientHeight);
}

/** Where a row is once it isn't pushed any more. */
export function restingRect(row: Element): DOMRect {
  const { x, y, width, height } = row.getBoundingClientRect();
  const push = new DOMMatrix(getComputedStyle(row).transform).m42;
  return new DOMRect(x, y - push, width, height);
}
