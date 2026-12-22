import { useMemo } from 'react';

// Splits text into words, also for languages without spaces between them.
const splitter = new Intl.Segmenter(undefined, { granularity: 'word' });

/**
 * The line being spoken right now. Each word is its own element, so a new word
 * can fade in (styles/motion.css) while the ones before it stay as they are.
 * React matches words by position: a corrected word changes without a fade.
 */
export function LiveWords({ text }: { text: string }) {
  const words = useMemo(() => [...splitter.segment(text)].map((s) => s.segment), [text]);
  return words.map((word, i) => (
    <span key={i} className="live-word">
      {word}
    </span>
  ));
}
