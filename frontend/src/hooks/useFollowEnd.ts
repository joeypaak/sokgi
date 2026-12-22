import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { endOf, gentleScroll, NO_PUSH } from '../lib/gentleScroll';

const NEAR = 80; // px from the end that still count as being at the end

/**
 * Keeps the end of a growing page in view while `active`. If you scroll up to
 * read something, it leaves you alone until you are back at the end.
 * `changes` are the things that can make the page longer.
 */
export function useFollowEnd(
  scroller: RefObject<HTMLElement | null>,
  active: boolean,
  changes: readonly unknown[],
) {
  const atEnd = useRef(true);
  const lastTop = useRef(0);
  const push = useRef(NO_PUSH);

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

    push.current = gentleScroll(page, endOf(page), lastTop.current, push.current);
    lastTop.current = page.scrollTop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ...changes]);
}
