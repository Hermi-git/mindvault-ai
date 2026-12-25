import { cn } from '@/lib/utils';

/** Colours checked for colour-blind readers; the letters say the same thing. */
const KINDS: Record<string, { letters: string; tile: string }> = {
  pdf: { letters: 'PDF', tile: 'bg-coral text-black' },
  docx: { letters: 'DOC', tile: 'bg-signal text-white' },
  markdown: { letters: 'MD', tile: 'bg-saffron text-black' },
  text: { letters: 'TXT', tile: 'bg-saffron text-black' },
};

export const kindOf = (sourceType: string) => KINDS[sourceType] ?? KINDS.text;

export function FileMark({ type, className }: { type: string; className?: string }) {
  const { letters, tile } = kindOf(type);
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-lg text-[11px] font-bold tracking-wide',
        tile,
        className,
      )}
    >
      {letters}
    </span>
  );
}
