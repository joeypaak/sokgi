import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { endOf, gentleScroll, NO_PUSH, restingRect } from '../lib/gentleScroll';

// Parts of the visible height, from the top.
const LOWEST = 0.6; // the playing line doesn't go below this, so you see what comes next
const RETURN = 0.2; // where it is put when it was above the screen

/** The part of the page that isn't under the bars at the top and bottom. */
function viewOf(page: HTMLElement) {
  const box = page.getBoundingClientRect();
  const { paddingTop, paddingBottom } = getComputedStyle(page);
  const top = box.top + parseFloat(paddingTop);
  const bottom = box.bottom - parseFloat(paddingBottom);
  return { top, bottom, height: bottom - top };
}

/**
 * Keeps the line that is playing in view. `index` says which one it is, or null
 * when nothing plays. If you scroll it off the screen, the page leaves you
 * alone until you scroll back to it, choose another place in the audio, or
 * press play again. While `hold` is true, for example during an edit, nothing
 * scrolls.
 */
export function useFollowPlaying(
  scroller: RefObject<HTMLElement | null>,
  index: number | null,
  hold: boolean,
) {
  const following = useRef(true);
  const lastIndex = useRef<number | null>(null);
  const lastTop = useRef(0);
  const scrolledAt = useRef(-Infinity); // when you scrolled, in ms
  const push = useRef(NO_PUSH);

  useEffect(() => {
    const page = scroller.current!;
    const onScroll = () => {
      if (page.scrollTop === lastTop.current) return; // that was us
      lastTop.current = page.scrollTop;
      scrolledAt.current = performance.now();
      const row = page.querySelector('.transcript-row.is-playing');
      if (!row) return;
      const { top, bottom } = restingRect(row);
      const view = viewOf(page);
      following.current = bottom > view.top && top < view.bottom;
    };
    page.addEventListener('scroll', onScroll, { passive: true });
    return () => page.removeEventListener('scroll', onScroll);
  }, [scroller]);

  useLayoutEffect(() => {
    const before = lastIndex.current;
    lastIndex.current = index;
    if (index === null || index === before) return;
    const isNext = before !== null && index === before + 1;
    if (!isNext) following.current = true; // you pressed play or chose a place
    if (hold || !following.current) return;
    // Don't pull the page away while you are scrolling or selecting text.
    if (isNext && performance.now() - scrolledAt.current < 1000) return;
    if (window.getSelection()?.isCollapsed === false) return;

    const page = scroller.current!;
    const row = page.querySelector('.transcript-row.is-playing');
    if (!row) return;
    const { top, bottom } = restingRect(row);
    const view = viewOf(page);
    const lowest = view.top + view.height * LOWEST;
    let way = 0;
    if (bottom > lowest) {
      way = Math.min(bottom - lowest, top - view.top); // A very long line shows its start.
    } else if (top < view.top) {
      way = top - (view.top + view.height * RETURN);
    }
    if (way === 0) return;
    const from = page.scrollTop;
    const to = Math.max(0, Math.min(endOf(page), from + way));
    push.current = gentleScroll(page, to, from, push.current);
    lastTop.current = page.scrollTop;
  }, [scroller, index, hold]);
}
