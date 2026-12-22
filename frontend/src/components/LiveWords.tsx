import { useLayoutEffect, useMemo, useRef } from 'react';

// Splits text into words, also for languages without spaces between them.
const splitter = new Intl.Segmenter(undefined, { granularity: 'word' });

/**
 * One word on screen. `solid` is how many of its letters were there before; the
 * rest fades in. While someone speaks, the last word is often only half
 * recognized ("학교" becomes "학교에서"), and only the new letters should fade.
 */
interface Word {
  key: string;
  text: string;
  solid: number;
}

/** Compares the text with the words on screen, to find out what is new. */
function compare(text: string, before: Word[]): Word[] {
  const solidBefore = new Map(before.map((word) => [word.key, word.solid]));
  const seen = new Map<string, number>();
  return [...splitter.segment(text)].map(({ segment }, i) => {
    // The second "the" gets the key "the 2". So when a word is added in the
    // middle, React still recognizes the words after it and leaves them alone.
    const nth = (seen.get(segment) ?? 0) + 1;
    seen.set(segment, nth);
    const key = `${segment} ${nth}`;
    const solid = solidBefore.get(key) ?? sharedStart(segment, before[i]?.text ?? '');
    return { key, text: segment, solid };
  });
}

/** How many letters two words have in common at the start. */
function sharedStart(a: string, b: string): number {
  let n = 0;
  while (n < a.length && a[n] === b[n]) n++;
  return n;
}

const allSolid = (text: string): Word[] =>
  compare(text, []).map((word) => ({ ...word, solid: word.text.length }));

/**
 * Text that grows and changes while someone speaks. Whatever is new fades in
 * (.live-word in styles/motion.css), and the rest stays as it is.
 * `alreadyShown` is text that was on screen before, somewhere else.
 */
export function LiveWords({ text, alreadyShown = '' }: { text: string; alreadyShown?: string }) {
  const onScreen = useRef<Word[] | null>(null);
  onScreen.current ??= allSolid(alreadyShown);
  const words = useMemo(() => compare(text, onScreen.current!), [text]);
  useLayoutEffect(() => {
    onScreen.current = words;
  }, [words]);

  return words.map(({ key, text, solid }) => (
    <span key={key}>
      {text.slice(0, solid)}
      {solid < text.length && <span className="live-word">{text.slice(solid)}</span>}
    </span>
  ));
}
