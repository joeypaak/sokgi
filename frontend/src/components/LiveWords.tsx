import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { reducedMotion } from '../lib/motion';

const GLIDE = { duration: 320, easing: 'cubic-bezier(0.3, 0.9, 0.3, 1)' };
const FADE_OUT = { duration: 320, easing: 'ease-in-out', fill: 'forwards' } as const;

// Splits text into words, also for languages without spaces between them.
const splitter = new Intl.Segmenter(undefined, { granularity: 'word' });

/**
 * One word on screen. `solid` is how many of its letters were there before; the
 * rest fades in. While someone speaks, the last word is often only half
 * recognized ("학교" becomes "학교에서"), and only the new letters should fade.
 */
export interface LiveWord {
  key: string;
  text: string;
  solid: number;
  /** The word before the change that this one continues, until that is shown. */
  from?: LiveWord;
  /** Where it is, measured from the transcript's corner. */
  box?: { left: number; top: number; height: number };
}

function split(text: string): LiveWord[] {
  const seen = new Map<string, number>();
  return [...splitter.segment(text)].map(({ segment }) => {
    // The second "the" gets the key "the 2". So when a word is added in the
    // middle, React still recognizes the words after it and leaves them alone.
    const nth = (seen.get(segment) ?? 0) + 1;
    seen.set(segment, nth);
    return { key: `${segment} ${nth}`, text: segment, solid: 0 };
  });
}

/** Compares the text with the words on screen, to find out what is new. */
function compare(text: string, before: LiveWord[]): LiveWord[] {
  const words = split(text);
  const old = new Map(before.map((word) => [word.key, word]));
  const kept = new Set(words.map((word) => word.key));
  return words.map((word, i) => {
    const same = old.get(word.key);
    if (same) return { ...word, solid: same.solid, from: same };
    // Not there before. Maybe it corrects the word that was in its place.
    const replaced = before[i];
    if (!replaced || kept.has(replaced.key)) return word;
    const solid = sharedStart(word.text, replaced.text);
    return solid > 0 ? { ...word, solid, from: replaced } : word;
  });
}

/** How many letters two words have in common at the start. */
function sharedStart(a: string, b: string): number {
  let n = 0;
  while (n < a.length && a[n] === b[n]) n++;
  return n;
}

/** Slides words that had to move, and fades out letters that are gone. */
function showChange(before: LiveWord[], words: LiveWord[], line: Element, ghosts: Element) {
  const staying = new Map<LiveWord, number>(); // old word -> how many letters stay
  words.forEach((word, i) => {
    const { from, box } = word;
    if (!from) return;
    staying.set(from, from.key === word.key ? from.text.length : word.solid);
    if (!from.box || !box) return;
    const dx = from.box.left - box.left;
    // A word that went to another line would fly across the text. Let it jump.
    if (Math.abs(dx) < 0.5 || Math.abs(from.box.top - box.top) > 2) return;
    line.children[i].animate({ left: [`${dx}px`, '0px'] }, GLIDE);
  });

  const corner = ghosts.getBoundingClientRect();
  const column = columnOf(ghosts);
  for (const word of before) {
    const stays = staying.get(word) ?? 0;
    if (!word.box || stays === word.text.length || !word.text.trim()) continue;
    const ghost = document.createElement('span');
    // The letters that stay are in here too, but invisible, to take up room.
    const room = document.createElement('span');
    room.style.visibility = 'hidden';
    room.textContent = word.text.slice(0, stays);
    ghost.append(room, word.text.slice(stays));
    ghost.style.left = `${word.box.left - (corner.left - column.left)}px`;
    ghost.style.top = `${word.box.top - (corner.top - column.top)}px`;
    ghost.style.lineHeight = `${word.box.height}px`;
    ghosts.append(ghost);
    ghost.animate({ opacity: [1, 0] }, FADE_OUT).onfinish = () => ghost.remove();
  }
}

const columnOf = (el: Element) => el.closest('.transcript-column')!.getBoundingClientRect();

const NOTHING: LiveWord[] = [];

/**
 * Text that grows and changes while someone speaks. New letters fade in
 * (.live-word in styles/motion.css), old ones fade out, and the rest stays.
 *
 * `before` are words that were on screen until now, in another LiveWords.
 * `shown` receives the words that are on screen, to pass them on like that.
 */
export function LiveWords({
  text,
  before = NOTHING,
  shown,
}: {
  text: string;
  before?: LiveWord[];
  shown?: RefObject<LiveWord[]>;
}) {
  const lineRef = useRef<HTMLSpanElement>(null);
  const ghostsRef = useRef<HTMLSpanElement>(null);
  // Words from elsewhere have faded in there already.
  const onScreen = useRef<LiveWord[]>(before.map((word) => ({ ...word, solid: word.text.length })));
  const words = useMemo(() => compare(text, onScreen.current), [text]);

  // React has changed the page, but the browser hasn't painted it yet.
  useLayoutEffect(() => {
    const previous = onScreen.current;
    if (previous === words) return;
    const line = lineRef.current!;
    const column = columnOf(line);
    words.forEach((word, i) => {
      const el = line.children[i];
      el.getAnimations().forEach((animation) => animation.cancel());
      const box = el.getClientRects()[0];
      if (box) {
        word.box = { left: box.left - column.left, top: box.top - column.top, height: box.height };
      }
    });
    if (!reducedMotion()) showChange(previous, words, line, ghostsRef.current!);
    for (const word of words) word.from = undefined; // or it would keep every older word
    onScreen.current = words;
    if (shown) shown.current = words;
  }, [words, shown]);

  return (
    <>
      <span ref={lineRef} className="live-words">
        {words.map(({ key, text, solid }) => (
          <span key={key}>
            {text.slice(0, solid)}
            {solid < text.length && <span className="live-word">{text.slice(solid)}</span>}
          </span>
        ))}
      </span>
      {/* Filled by showChange(), not by React. */}
      <span ref={ghostsRef} className="live-ghosts" aria-hidden="true" />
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
