import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { draggable } from '../../lib/drag';
import { reducedMotion } from '../../lib/motion';

/** How each kind of switch marks its chosen option. */
const CHOSEN = ".is-active, [aria-selected='true']";

/** Where an option is inside its switch: exactly what the pill has to cover. */
function measure(option: HTMLElement) {
  // offsetLeft and offsetWidth would be simpler, but they are rounded. Boxes on
  // screen are exact, but smaller than real while a dialog is still growing,
  // so undo that scale.
  const group = option.parentElement!;
  const box = group.getBoundingClientRect();
  const scale = box.width / parseFloat(getComputedStyle(group).width) || 1;
  const left = (option.getBoundingClientRect().left - box.left) / scale - group.clientLeft;
  const width = parseFloat(getComputedStyle(option).width) || 0;
  return { option, left, width, center: left + width / 2 };
}

/**
 * The pill behind the chosen option of a switch. Put it first inside the
 * switch. When the choice changes, it slides over from the old option. It can
 * also be dragged to another option.
 */
export function SlidingPill() {
  const ref = useRef<HTMLSpanElement>(null);
  const lastChosen = useRef<Element | null>(null);
  const dragging = useRef(false);

  /** Puts the pill on the chosen option. It slides there if the choice changed
      since the last time, or if `slide` is set. */
  const place = useCallback((slide = false) => {
    if (dragging.current) return;
    const pill = ref.current!;
    const chosen = pill.parentElement!.querySelector<HTMLElement>(CHOSEN);
    pill.hidden = !chosen;
    if (!chosen) return;

    const before = pill.getBoundingClientRect();
    const { left, width } = measure(chosen);
    pill.style.left = `${left}px`;
    pill.style.width = `${width}px`;

    // Don't slide when the switch first appears or is resized. `before` is
    // where the pill is on screen right now, so a quick second click continues
    // from the middle of a slide.
    const changed = lastChosen.current !== null && lastChosen.current !== chosen;
    lastChosen.current = chosen;
    if (!(changed || slide) || before.width === 0 || reducedMotion()) return;
    pill.getAnimations().forEach((animation) => animation.cancel());
    const after = pill.getBoundingClientRect();

    // The front edge leaves first and the back edge catches up, so the pill
    // stretches on the way. It never sticks out of the switch.
    const forward = after.left > before.left;
    const part = (from: number, to: number, isFront: boolean) =>
      from + (to - from) * (isFront ? 0.85 : 0.35);
    const midLeft = part(before.left, after.left, !forward);
    const midRight = part(before.right, after.right, forward);
    const at = (left: number, width: number) => ({
      transform: `translateX(${left - after.left}px)`,
      width: `${width}px`,
    });
    pill.animate(
      [
        { ...at(before.left, before.width), easing: 'ease-out' },
        { ...at(midLeft, midRight - midLeft), offset: 0.35, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
        at(after.left, after.width),
      ],
      { duration: 320 },
    );
  }, []);

  // After every render: the parent re-renders when its choice changes. A
  // layout effect runs before the screen is painted, so nothing flashes.
  useLayoutEffect(() => place());

  // The switch can also change size without a render, like the sidebar's.
  useEffect(() => {
    const observer = new ResizeObserver(() => place());
    observer.observe(ref.current!.parentElement!);
    return () => observer.disconnect();
  }, [place]);

  // Drag the pill, by pressing the chosen option.
  useEffect(() => {
    const pill = ref.current!;
    const group = pill.parentElement!;
    return draggable(group, (pressed) => {
      const chosen = group.querySelector<HTMLElement>(CHOSEN);
      if (!chosen?.contains(pressed)) return null;
      const stops = [...group.querySelectorAll('button')].map(measure);
      const first = stops[0].center;
      const last = stops[stops.length - 1].center;
      const start = measure(chosen).center;
      const at = (dx: number) => Math.min(last, Math.max(first, start + dx));

      return {
        move: (dx) => {
          if (!dragging.current) {
            dragging.current = true;
            pill.getAnimations().forEach((animation) => animation.cancel());
          }
          // Options differ in width, so blend the two the pill is between.
          const center = at(dx);
          const next = Math.max(1, stops.findIndex((stop) => stop.center >= center));
          const [a, b] = [stops[next - 1], stops[next]];
          const t = (center - a.center) / (b.center - a.center);
          pill.style.left = `${a.left + (b.left - a.left) * t}px`;
          pill.style.width = `${a.width + (b.width - a.width) * t}px`;
        },
        end: (dx) => {
          dragging.current = false;
          const distance = (stop: { center: number }) => Math.abs(stop.center - at(dx ?? 0));
          const nearest = stops.reduce((a, b) => (distance(b) < distance(a) ? b : a)).option;
          if (nearest === chosen) return place(true);
          nearest.click(); // React then renders the new choice, and place() runs
          // Go back if the choice wasn't accepted.
          requestAnimationFrame(() => ref.current && place());
        },
      };
    });
  }, [place]);

  return <span ref={ref} className="sliding-pill" aria-hidden="true" />;
}
