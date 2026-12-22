import { t } from '../i18n';
import type { Session, TranscriptSegment } from './session';

/** Which model tells voices apart (SpeakersID in internal/models/catalog.go). */
export const SPEAKER_MODEL_ID = 'nemotron-3-diarization';

/** What the user calls each speaker: {"1": "Dr. Kim"}. */
export type SpeakerNames = Record<string, string>;

/** A speaker number, such as "1", or null when it isn't known who spoke. */
export type Speaker = string | null;

/** Everything one person says until someone else speaks. */
export interface SpeakerBlock {
  speaker: Speaker;
  segments: TranscriptSegment[];
}

export function hasSpeakers(session: Pick<Session, 'conversation' | 'segments'>): boolean {
  return session.conversation && session.segments.some((s) => s.speaker);
}

/**
 * The model sometimes takes one person for two. Giving both numbers the same
 * name joins them: from then on, the lowest number stands for both.
 */
export function person(speaker: string | null | undefined, names: SpeakerNames): Speaker {
  if (!speaker) return null;
  const name = names[speaker];
  if (!name) return speaker;
  const same = Object.keys(names).filter((n) => names[n] === name);
  return String(Math.min(...same.map(Number)));
}

export function speakerName(speaker: Speaker, names: SpeakerNames): string {
  if (!speaker) return t('Unknown speaker');
  return names[speaker] || t('Speaker {n}', { n: speaker });
}

/** What stands in the round picture: the first letter of the name, or the number. */
export function speakerInitial(speaker: Speaker, names: SpeakerNames): string {
  if (!speaker) return '?';
  // [...text] splits into whole characters, even ones like 👩.
  return names[speaker] ? [...names[speaker]][0].toUpperCase() : speaker;
}

/** A line of which the speaker isn't known belongs to the block before it. */
export function speakerBlocks({
  segments,
  speakerNames,
}: Pick<Session, 'segments' | 'speakerNames'>): SpeakerBlock[] {
  const blocks: SpeakerBlock[] = [];
  for (const segment of segments) {
    const speaker = person(segment.speaker, speakerNames);
    const last = blocks[blocks.length - 1];
    if (last && (!speaker || speaker === last.speaker)) last.segments.push(segment);
    else blocks.push({ speaker, segments: [segment] });
  }
  return blocks;
}
