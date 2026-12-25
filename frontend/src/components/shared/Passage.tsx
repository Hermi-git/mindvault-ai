import { splitAtClosest } from '@/lib/passage';

/** Text from a document, with the part closest to `claim` highlighted. */
export function Passage({ text, claim }: { text: string; claim: string }) {
  const { before, match, after } = splitAtClosest(text, claim);
  return (
    <p className="font-serif text-[17px] leading-[1.65] break-words whitespace-pre-line">
      {before}
      {match && <mark>{match}</mark>}
      {after}
    </p>
  );
}
