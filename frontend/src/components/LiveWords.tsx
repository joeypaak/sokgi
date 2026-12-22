import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { reducedMotion } from '../lib/motion';
import { nextWords, type Word } from '../lib/wordDiff';

const FADE_IN = { duration: 400, easing: 'ease-out' };
const FADE_OUT = { duration: 260, easing: 'ease-out', fill: 'forwards' } as const;
const GLIDE = { duration: 440, easing: 'cubic-bezier(0.45, 0.1, 0.25, 1)' };
const MORPH = { ...GLIDE, fill: 'forwards' } as const;

/** Where something is, measured from the transcript's corner. */
interface Box {
  left: number;
  top: number;
  height: number;
}
type PlacedWord = Word & { box?: Box };

/** What a LiveWords has on screen. */
export interface Shown {
  words: PlacedWord[];
  /** Of the transcript. If it changes, the lines break differently. */
  width: number;
}
export const NOTHING: Shown = { words: [], width: 0 };

/** The transcript's corner. While the page scrolls (hooks/useFollowEnd.ts), all rows
    are pushed down a bit, so the corner counts as pushed down too. */
function columnOf(el: Element) {
  const { left, top, width } = el.closest('.transcript-column')!.getBoundingClientRect();
  const push = new DOMMatrix(getComputedStyle(el.closest('.transcript-row')!).transform).m42;
  return { left, top: top + push, width };
}

/** Draws letters on top of the line. `before` and `after` are invisible, and
    only there so that `middle` is where it is within its word. */
function drawOnTop(layer: Element, at: Box, before: string, middle: string, after: string) {
  const word = document.createElement('span');
  const [head, mid, tail] = [before, middle, after].map((text) => {
    const part = document.createElement('span');
    part.textContent = text;
    word.append(part);
    return part;
  });
  head.style.visibility = tail.style.visibility = 'hidden';
  mid.style.display = 'inline-block'; // only a block can be stretched
  mid.style.transformOrigin = 'left';

  const corner = layer.getBoundingClientRect();
  const column = columnOf(layer);
  word.style.left = `${at.left - (corner.left - column.left)}px`;
  word.style.top = `${at.top - (corner.top - column.top)}px`;
  word.style.lineHeight = `${at.height}px`;
  layer.append(word);
  return { word, mid, tail };
}

function fadeOut(layer: Element, text: string, at: Box, before = '', after = '') {
  const { word, mid } = drawOnTop(layer, at, before, text, after);
  mid.animate({ opacity: [1, 0] }, FADE_OUT).onfinish = () => word.remove();
}

/**
 * Turns the old letters of a word into the new ones: both are stretched to the
 * same width on the way, while one blurs out and the other gets sharp.
 */
function morph(layer: Element, old: PlacedWord, now: PlacedWord, el: Element) {
  const [mid, tail] = el.children;
  const before = now.text.slice(0, now.start);
  const after = now.text.slice(now.end);
  const oldLetters = old.text.slice(before.length, old.text.length - after.length);
  const newLetters = now.text.slice(now.start, now.end);

  const from = drawOnTop(layer, old.box!, before, oldLetters, after);
  if (after) {
    const dx = from.tail.getBoundingClientRect().left - tail.getBoundingClientRect().left;
    tail.animate({ left: [`${dx}px`, '0px'] }, GLIDE);
  }
  // Letters were only added, or only removed, or go on in the next line.
  if (!oldLetters || !newLetters || mid.getClientRects().length > 1) {
    from.word.remove();
    if (oldLetters) fadeOut(layer, oldLetters, old.box!, before, after);
    mid.animate({ opacity: [0, 1] }, FADE_IN);
    return;
  }

  const to = drawOnTop(layer, now.box!, before, newLetters, after);
  const a = from.mid.getBoundingClientRect();
  const b = to.mid.getBoundingClientRect();
  // Very different widths would squash the letters into a line.
  const stretch = Math.min(2.2, Math.max(0.45, b.width / a.width));
  const [sharp, blurred] = ['blur(0px)', 'blur(2px)'];
  from.mid.animate(
    {
      transform: ['none', `translateX(${b.left - a.left}px) scaleX(${stretch})`],
      opacity: [1, 0],
      filter: [sharp, blurred],
    },
    MORPH,
  );
  to.mid.animate(
    {
      transform: [`translateX(${a.left - b.left}px) scaleX(${1 / stretch})`, 'none'],
      opacity: [0, 1],
      filter: [blurred, sharp],
    },
    MORPH,
  );
  // Meanwhile the real letters are invisible. This has no `fill`, so whatever
  // happens, they are back when the time is over.
  mid.animate({ opacity: [0, 0] }, GLIDE).onfinish = () => {
    from.word.remove();
    to.word.remove();
  };
}

function animateChange(before: PlacedWord[], now: PlacedWord[], line: Element, layer: Element) {
  const gone = new Map(before.map((word) => [word.id, word]));
  now.forEach((word, i) => {
    const el = line.children[i];
    const old = gone.get(word.id);
    gone.delete(word.id);
    if (!old) {
      el.animate({ opacity: [0, 1] }, FADE_IN);
    } else if (!old.box || !word.box) {
      if (old.text !== word.text) el.children[0].animate({ opacity: [0, 1] }, FADE_IN);
    } else if (Math.abs(old.box.top - word.box.top) > 2) {
      // On another line now. Gliding there would cross the whole text.
      fadeOut(layer, old.text, old.box);
      el.animate({ opacity: [0, 1] }, FADE_IN);
    } else {
      const dx = old.box.left - word.box.left;
      if (Math.abs(dx) > 0.5) el.animate({ left: [`${dx}px`, '0px'] }, GLIDE);
      if (old.text !== word.text) morph(layer, old, word, el);
    }
  });
  for (const word of gone.values()) if (word.box) fadeOut(layer, word.text, word.box);
}

/**
 * Text that grows and changes while someone speaks. New words fade in, words
 * that are corrected morph, and the rest stays or slides to make room.
 *
 * `before` is what was on screen until now, in another LiveWords. `shown`
 * receives what is on screen, to pass it on like that. A `placeholder` is shown
 * while there is no text; it never morphs into a word.
 */
export function LiveWords({
  text,
  placeholder = '',
  before = NOTHING,
  shown,
}: {
  text: string;
  placeholder?: string;
  before?: Shown;
  shown?: RefObject<Shown>;
}) {
  const lineRef = useRef<HTMLSpanElement>(null);
  const layerRef = useRef<HTMLSpanElement>(null);
  const onScreen = useRef(before);
  const hadText = useRef(true);

  const visible = text || placeholder;
  const words: PlacedWord[] = useMemo(() => {
    const old = onScreen.current.words;
    if (hadText.current === Boolean(text)) return nextWords(visible, old);
    // Between placeholder and text nothing matches. New ids for all words.
    const first = Math.max(0, ...old.map((word) => word.id)) + 1;
    return nextWords(visible, []).map((word) => ({ ...word, id: word.id + first }));
  }, [visible, text]);

  // React has changed the page, but the browser hasn't painted it yet.
  useLayoutEffect(() => {
    const previous = onScreen.current;
    if (previous.words === words) return;
    const line = lineRef.current!;
    const layer = layerRef.current!;
    // If the last change is still moving, finish it now.
    line.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
    layer.replaceChildren();

    const column = columnOf(line);
    words.forEach((word, i) => {
      const box = line.children[i].getClientRects()[0];
      word.box = box && {
        left: box.left - column.left,
        top: box.top - column.top,
        height: box.height,
      };
    });
    if (!reducedMotion()) {
      const sameLines = Math.abs(previous.width - column.width) < 1;
      const old = sameLines
        ? previous.words
        : previous.words.map((word) => ({ ...word, box: undefined }));
      animateChange(old, words, line, layer);
    }
    onScreen.current = { words, width: column.width };
    hadText.current = Boolean(text);
    if (shown) shown.current = onScreen.current;
  }, [words, text, shown]);

  return (
    <>
      <span ref={lineRef} className="live-words">
        {words.map((word) => (
          // Always the same three parts, so the changed letters can move alone.
          <span key={word.id}>
            {word.text.slice(0, word.start)}
            <span>{word.text.slice(word.start, word.end)}</span>
            <span>{word.text.slice(word.end)}</span>
            {word.gap}
          </span>
        ))}
      </span>
      {/* Filled by drawOnTop(), not by React. */}
      <span ref={layerRef} className="live-ghosts" aria-hidden="true" />
    </>
  );
}

/**
 * The bar at the end of the live line. It glides to its new place whenever
 * `position` changes, which can be any text that says what is in front of it.
 */
export function LiveCursor({ position }: { position: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const home = useRef<{ x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    const cursor = ref.current!;
    const column = columnOf(cursor);
    const place = () => {
      const box = cursor.getBoundingClientRect();
      return { x: box.left - column.left, y: box.top - column.top };
    };
    // If it is still gliding, continue from where it is right now.
    const seen = place();
    cursor.getAnimations().forEach((a) => a.id === 'glide' && a.cancel());
    const next = place();
    const last = home.current;
    home.current = next;
    if (!last || reducedMotion()) return;
    const dx = last.x + (seen.x - next.x) - next.x;
    const dy = last.y + (seen.y - next.y) - next.y;
    if (Math.abs(dx) + Math.abs(dy) < 0.5) return;
    cursor.animate(
      { transform: [`translate(${dx}px, ${dy}px)`, 'none'] },
      { ...GLIDE, id: 'glide' },
    );
  }, [position]);

  return <span ref={ref} className="live-cursor" aria-hidden="true" />;
}
