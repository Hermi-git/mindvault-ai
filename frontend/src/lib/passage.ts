import type { Citation } from '@/services/api';

const MARKER = /\[(\d+)\]/g;

type Position = Pick<Citation, 'page_number' | 'line_from' | 'line_to'>;

/** "Page 4, lines 14–17", or null when the format has neither (Word files). */
export function describePosition(position: Position): string | null {
  const parts: string[] = [];
  if (position.page_number !== null) parts.push(`page ${position.page_number}`);
  if (position.line_from !== null) {
    const { line_from: from, line_to: to } = position;
    parts.push(to === null || to === from ? `line ${from}` : `lines ${from}–${to}`);
  }
  if (!parts.length) return null;
  const text = parts.join(', ');
  return text[0].toUpperCase() + text.slice(1);
}

/** The numbers an answer really cites, in reading order. */
export function citedNumbers(answer: string): number[] {
  return [...new Set([...answer.matchAll(MARKER)].map((match) => Number(match[1])))];
}

/** Turn [2] into a link the answer renderer shows as a source button. */
export function linkCitations(answer: string, citations: Citation[]): string {
  const known = new Set(citations.map((citation) => citation.number));
  return answer.replace(MARKER, (marker, number) =>
    known.has(Number(number)) ? `[${number}](#source-${number})` : marker,
  );
}

/** What the answer says at the places where it cites `number`. */
export function claimFor(answer: string, number: number): string {
  return sentences(answer)
    .filter((sentence) => sentence.includes(`[${number}]`))
    .join(' ')
    .replace(MARKER, '');
}

/**
 * Split a passage around the sentence closest to `claim`, by shared words.
 * Returns the whole passage as `before` when nothing is close enough.
 */
export function splitAtClosest(passage: string, claim: string) {
  const wanted = words(claim);
  let best = { score: 1, sentence: '' };
  for (const sentence of sentences(passage)) {
    const score = [...words(sentence)].filter((word) => wanted.has(word)).length;
    if (score > best.score) best = { score, sentence };
  }
  const match = best.sentence.trim();
  const at = match ? passage.indexOf(match) : -1;
  if (at < 0) return { before: passage, match: '', after: '' };
  return {
    before: passage.slice(0, at),
    match,
    after: passage.slice(at + match.length),
  };
}

// A sentence ends at . ! ? before a space, or at a blank line. Citation markers
// may sit on either side of the full stop, so they stay with their sentence.
function sentences(text: string): string[] {
  return text.match(/[\s\S]+?(?:[.!?](?:\s*\[\d+\])*(?=\s|$)|\n\s*\n|$)/g) ?? [];
}

const COMMON = new Set(
  'the and for are was with that this from your you can not have has any all'.split(' '),
);

function words(text: string): Set<string> {
  const found = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return new Set(
    found.filter((word) => !COMMON.has(word) && (word.length > 2 || /\d/.test(word))),
  );
}
