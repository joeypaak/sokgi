import { formatSrtTimestamp, formatTimestamp, type Session } from './session';

type Transcript = Pick<Session, 'title' | 'segments'>;

export function transcriptText({ segments }: Transcript, timestamps = false): string {
  return segments
    .map((s) => (timestamps ? `${formatTimestamp(s.timestampSec)}  ${s.text}` : s.text))
    .join('\n');
}

export function transcriptMarkdown({ title, segments }: Transcript): string {
  return [
    `# ${title}`,
    '',
    ...segments.map((s) => `- **${formatTimestamp(s.timestampSec)}** ${s.text}`),
  ].join('\n');
}

export function transcriptSrt({ segments }: Transcript): string {
  return segments
    .map((s, index) => {
      const end = segments[index + 1]?.timestampSec ?? s.timestampSec + 3;
      return `${index + 1}\n${formatSrtTimestamp(s.timestampSec)} --> ${formatSrtTimestamp(end)}\n${s.text}\n`;
    })
    .join('\n');
}
