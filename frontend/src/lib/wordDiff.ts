/**
 * Works out which words of a changing text stayed, changed, came or went.
 * It only compares text; components/LiveWords.tsx shows the result.
 */
export interface Word {
  /** Stays the same while the word stays or is replaced by another one. */
  id: number;
  text: string;
  /** The space after it. */
  gap: string;
  /** False for punctuation. */
  isWord: boolean;
  /** The letters that the last change touched: from `start` up to `end`. */
  start: number;
  end: number;
}

// Splits text into words, also for languages without spaces between them.
const splitter = new Intl.Segmenter(undefined, { granularity: 'word' });

function split(text: string): Omit<Word, 'id'>[] {
  const words: Omit<Word, 'id'>[] = [];
  for (const { segment, isWordLike } of splitter.segment(text.trimStart())) {
    if (segment.trim()) {
      const isWord = Boolean(isWordLike);
      words.push({ text: segment, gap: '', isWord, start: 0, end: segment.length });
    } else {
      words[words.length - 1].gap += segment;
    }
  }
  return words;
}

/**
 * Finds the words that both texts have in the same order, as many as possible
 * ("longest common subsequence", which is also how Git compares files).
 * Returns pairs of positions: [in the old text, in the new text].
 */
function matches(old: { text: string }[], now: { text: string }[]): [number, number][] {
  // best[i][j] = how many words match from old[i] and now[j] to the end.
  const best = Array.from({ length: old.length + 1 }, () => new Array(now.length + 1).fill(0));
  for (let i = old.length - 1; i >= 0; i--) {
    for (let j = now.length - 1; j >= 0; j--) {
      best[i][j] =
        old[i].text === now[j].text
          ? best[i + 1][j + 1] + 1
          : Math.max(best[i + 1][j], best[i][j + 1]);
    }
  }
  const pairs: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < old.length && j < now.length) {
    if (old[i].text === now[j].text) pairs.push([i++, j++]);
    else if (best[i + 1][j] >= best[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

/** The words of `text`. Those that continue a word of `before` have its id. */
export function nextWords<T extends Word>(text: string, before: T[]): Word[] {
  const now = split(text);
  let newId = Math.max(0, ...before.map((word) => word.id)) + 1;
  const result: Word[] = [];

  let i = 0;
  let j = 0;
  let lastMatch = -1;
  for (const [matchI, matchJ] of [...matches(before, now), [before.length, now.length]]) {
    // Between two words that stayed, new words replace the old ones in order.
    const shift = bestShift(before.slice(i, matchI), now.slice(j, matchJ));
    for (i -= shift; j < matchJ; i++, j++) {
      const old = i > lastMatch && i < matchI ? before[i] : undefined;
      if (old && old.isWord === now[j].isWord) {
        result.push({ ...now[j], id: old.id, ...changedPart(old.text, now[j].text) });
      } else {
        result.push({ ...now[j], id: newId++ });
      }
    }
    if (matchJ < now.length) {
      const { id, start, end } = before[matchI];
      result.push({ ...now[matchJ], id, start, end });
    }
    lastMatch = matchI;
    i = matchI + 1;
    j = matchJ + 1;
  }
  return result;
}

/**
 * When there are more words on one side than on the other, some have no
 * partner. This finds how far to shift the new words against the old ones so
 * that partners look alike: in "think" -> "really thought", "thought" should
 * be the partner, not "really". 1 = the first new word has no partner.
 */
function bestShift(old: { text: string }[], now: { text: string }[]): number {
  const spare = now.length - old.length;
  let best = 0;
  let bestScore = -1;
  for (let step = 0; step <= Math.abs(spare); step++) {
    const shift = spare > 0 ? step : -step;
    let score = 0;
    now.forEach((word, j) => {
      const partner = old[j - shift];
      if (!partner) return;
      const { start, end } = changedPart(partner.text, word.text);
      score += word.text.length - (end - start); // letters they share
    });
    if (score > bestScore) [best, bestScore] = [shift, score];
  }
  return best;
}

/** Which letters are different, without the same letters at both ends. */
function changedPart(old: string, now: string): { start: number; end: number } {
  const shorter = Math.min(old.length, now.length);
  let start = 0;
  while (start < shorter && old[start] === now[start]) start++;
  let same = 0;
  while (same < shorter - start && old.at(-1 - same) === now.at(-1 - same)) same++;
  return { start, end: now.length - same };
}
