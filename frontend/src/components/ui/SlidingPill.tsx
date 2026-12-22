import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

/** How each kind of switch marks its chosen option. */
const CHOSEN = ".is-active, [aria-selected='true']";

/**
 * The raised pill behind the chosen option of a switch (Soft 3D design only;
 * Flat hides it in app.css). Put it first inside the switch. When the choice
 * changes, it slides over from the old option.
 */
export function SlidingPill() {
  const ref = useRef<HTMLSpanElement>(null);
  const lastChosen = useRef<Element | null>(null);

  const place = useCallback(() => {
    const pill = ref.current!;
    const chosen = pill.parentElement!.querySelector<HTMLElement>(CHOSEN);
    pill.hidden = !chosen;
    if (!chosen) return;

    const before = pill.getBoundingClientRect();
    pill.style.left = `${chosen.offsetLeft}px`;
    pill.style.width = `${chosen.offsetWidth}px`;

    // Slide only when the choice changed, not when the switch first appears
    // or is resized. `before` is where the pill is on screen right now, so a
    // quick second click continues from the middle of a slide.
    const changed = lastChosen.current !== null && lastChosen.current !== chosen;
    lastChosen.current = chosen;
    if (!changed || before.width === 0) return; // width 0 = hidden by Flat
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    pill.getAnimations().forEach((animation) => animation.cancel());
    const after = pill.getBoundingClientRect();
    pill.animate(
      [
        { transform: `translateX(${before.left - after.left}px)`, width: `${before.width}px` },
        { transform: 'none', width: `${after.width}px` },
      ],
      { duration: 260, easing: 'cubic-bezier(0.3, 0.9, 0.3, 1)' },
    );
  }, []);

  // After every render: the parent re-renders when its choice changes. A
  // layout effect runs before the screen is painted, so nothing flashes.
  useLayoutEffect(place);

  // The switch can also change size without a render, like the sidebar's.
  useEffect(() => {
    const observer = new ResizeObserver(place);
    observer.observe(ref.current!.parentElement!);
    return () => observer.disconnect();
  }, [place]);

  return <span ref={ref} className="sliding-pill" aria-hidden="true" />;
}
