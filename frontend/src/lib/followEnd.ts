import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { reducedMotion } from './motion';

const NEAR = 80; // px from the end that still count as being at the end

/** The rows on screen, or about to be, when all rows are moved by `push`. The
    names of speakers stand between the rows, so they count as rows too. */
function visibleRows(page: HTMLElement, push: number): Element[] {
  const rows = page.querySelectorAll('.transcript-row, .speaker-head');
  // One more screen above, in case you scroll up while the rows are moving.
  const top = page.getBoundingClientRect().top - page.clientHeight;
  const visible: Element[] = [];
  for (let i = rows.length - 1; i >= 0; i--) {
    if (rows[i].getBoundingClientRect().bottom + push < top) break;
    visible.push(rows[i]);
  }
  return visible;
}

/** How far the page can scroll. Not from scrollHeight: while the rows are
    pushed down (see below), that is too large. */
function endOf(page: HTMLElement): number {
  const content = page.firstElementChild as HTMLElement;
  const { paddingTop, paddingBottom } = getComputedStyle(page);
  const height = parseFloat(paddingTop) + content.offsetHeight + parseFloat(paddingBottom);
  return Math.max(0, height - page.clientHeight);
}

/**
 * Keeps the end of a growing page in view while `active`. If you scroll up to
 * read something, it leaves you alone until you are back at the end.
 * `changes` are the things that can make the page longer.
 *
 * The browser's own smooth scrolling starts over with every new word, which
 * looks jerky. Here the page scrolls to the end at once, but the rows are
 * pushed down by the same distance, so that nothing seems to move. Then the
 * push is let go smoothly. The graphics chip does that part, so it stays smooth
 * even while the app is busy. Only the rows on screen are moved: with all of
 * them, a long transcript would freeze for a moment.
 */
export function useFollowEnd(
  scroller: RefObject<HTMLElement | null>,
  active: boolean,
  changes: readonly unknown[],
) {
  const atEnd = useRef(true);
  const lastTop = useRef(0);
  const moving = useRef<{ push: number; rows: Animation[] }>({ push: 0, rows: [] });

  useEffect(() => {
    const page = scroller.current!;
    const onScroll = () => {
      const left = endOf(page) - page.scrollTop;
      // Scrolling up means that you want to read, even if it's only a little.
      // If the page got shorter it also moves up, but then it is at its end.
      const up = page.scrollTop < lastTop.current;
      atEnd.current = left < (up ? 2 : NEAR);
      lastTop.current = page.scrollTop;
    };
    onScroll();
    page.addEventListener('scroll', onScroll, { passive: true });
    return () => page.removeEventListener('scroll', onScroll);
  }, [scroller]);

  useLayoutEffect(() => {
    if (active) atEnd.current = true; // a new recording starts at the end
  }, [active]);

  useLayoutEffect(() => {
    if (!active || !atEnd.current) return;
    const page = scroller.current!;

    // If it is still moving, continue from where it is right now.
    const { push: lastPush, rows } = moving.current;
    const progress = rows[0]?.effect?.getComputedTiming().progress ?? 1; // 1 = arrived
    let push = lastPush * (1 - progress);
    rows.forEach((animation) => animation.cancel());
    moving.current = { push: 0, rows: [] };
    page.scrollTop = endOf(page);
    push += page.scrollTop - lastTop.current;
    lastTop.current = page.scrollTop;
    if (Math.abs(push) < 0.5 || reducedMotion()) return;

    // Coming from far up, only show the last part of the way.
    const most = page.clientHeight / 3;
    push = Math.max(-most, Math.min(most, push));
    moving.current = {
      push,
      rows: visibleRows(page, push).map((row) =>
        row.animate(
          { transform: [`translateY(${push}px)`, 'none'] },
          { duration: 500, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)' },
        ),
      ),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ...changes]);
}
