import type { Turn } from '@/stores/conversationStore';
import { citedNumbers, describePosition } from './passage';

/** An answer as text, followed by the sources it cites. */
export function withSources(turn: Pick<Turn, 'answer' | 'citations'>): string {
  const sources = citedNumbers(turn.answer).flatMap((number) => {
    const found = turn.citations.find((citation) => citation.number === number);
    if (!found) return [];
    const place = [found.source, describePosition(found)].filter(Boolean).join(', ');
    return `[${number}] ${place}`;
  });
  return [turn.answer, sources.join('\n')].filter(Boolean).join('\n\n');
}

export function chatAsMarkdown(title: string, turns: Turn[]): string {
  const parts = turns
    .filter((turn) => turn.answer)
    .map((turn) => `## ${turn.question}\n\n${withSources(turn)}`);
  return `# ${title}\n\n${parts.join('\n\n')}\n`;
}

export function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${
    name
      .replace(/[^\p{L}\p{N} _-]/gu, '')
      .trim()
      .slice(0, 60) || 'chat'
  }.md`;
  link.click();
  URL.revokeObjectURL(url);
}
