import { formatSrtTimestamp, formatTimestamp, type Session } from './session';
import { hasSpeakers, person, speakerBlocks, speakerName } from './speakers';

type Transcript = Pick<Session, 'title' | 'segments' | 'conversation' | 'speakerNames'>;

export function transcriptText(session: Transcript, timestamps = false): string {
  if (hasSpeakers(session)) {
    return speakerBlocks(session)
      .map(({ speaker, segments }) => {
        const name = speakerName(speaker, session.speakerNames);
        const time = timestamps ? `  ${formatTimestamp(segments[0].timestampSec)}` : '';
        return [name + time, ...segments.map((s) => s.text)].join('\n');
      })
      .join('\n\n');
  }
  return session.segments
    .map((s) => (timestamps ? `${formatTimestamp(s.timestampSec)}  ${s.text}` : s.text))
    .join('\n');
}

export function transcriptMarkdown(session: Transcript): string {
  if (hasSpeakers(session)) {
    const blocks = speakerBlocks(session).map(
      ({ speaker, segments }) =>
        `**${speakerName(speaker, session.speakerNames)}** ${formatTimestamp(segments[0].timestampSec)}\n\n` +
        segments.map((s) => s.text).join(' '),
    );
    return [`# ${session.title}`, ...blocks].join('\n\n');
  }
  return [
    `# ${session.title}`,
    '',
    ...session.segments.map((s) => `- **${formatTimestamp(s.timestampSec)}** ${s.text}`),
  ].join('\n');
}

export function transcriptSrt(session: Transcript): string {
  const { segments, speakerNames } = session;
  const named = hasSpeakers(session);
  return segments
    .map((s, index) => {
      const end = segments[index + 1]?.timestampSec ?? s.timestampSec + 3;
      const who = named && s.speaker ? `${speakerName(person(s.speaker, speakerNames), speakerNames)}: ` : '';
      return `${index + 1}\n${formatSrtTimestamp(s.timestampSec)} --> ${formatSrtTimestamp(end)}\n${who}${s.text}\n`;
    })
    .join('\n');
}
