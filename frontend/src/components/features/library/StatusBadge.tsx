import { hasNoText, STATUS_LABEL } from '@/lib/documents';
import { cn } from '@/lib/utils';
import type { VaultDocument } from '@/services/api';

const LOOK = {
  pending: 'bg-black/[0.06]',
  processing: 'bg-marigold',
  ready: 'bg-secondary text-secondary-foreground',
  failed: 'bg-destructive text-white',
};

export function StatusBadge({ document }: { document: VaultDocument }) {
  const empty = hasNoText(document);
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        LOOK[empty ? 'failed' : document.status],
      )}
    >
      {document.status === 'processing' && (
        <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-black" />
      )}
      {empty ? 'No text found' : STATUS_LABEL[document.status]}
    </span>
  );
}
