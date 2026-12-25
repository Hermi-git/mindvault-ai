'use client';

import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { Passage } from '@/components/shared/Passage';
import { Button } from '@/components/ui/button';
import { describePosition } from '@/lib/passage';
import type { Citation } from '@/services/api';

interface SourcePanelProps {
  citation: Citation;
  /** Every passage read for this answer, to step through. */
  citations: Citation[];
  claim: string;
  onOpen: (number: number) => void;
  onClose: () => void;
}

/** The passage behind a number: beside the answer, or below it on phones. */
export function SourcePanel({ citation, citations, claim, onOpen, onClose }: SourcePanelProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const at = citations.indexOf(citation);
  const step = (by: number) => {
    const next = citations[at + by];
    return next && (() => onOpen(next.number));
  };

  return (
    <motion.aside
      aria-label={`Source ${citation.number}`}
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
      className="fixed inset-x-0 bottom-0 z-20 flex max-h-[65dvh] flex-col overflow-y-auto rounded-t-xl border-t border-black/20 bg-card lg:sticky lg:inset-auto lg:top-0 lg:h-dvh lg:max-h-none lg:w-100 lg:shrink-0 lg:rounded-none lg:border-t-0 lg:border-l lg:border-border"
    >
      <div className="sticky top-0 flex h-14 shrink-0 items-center gap-1 border-b bg-card pr-3 pl-5">
        <p className="flex-1 text-sm text-muted-foreground" aria-live="polite">
          Passage {at + 1} of {citations.length}
        </p>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Previous passage"
          disabled={!step(-1)}
          onClick={step(-1)}
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Next passage"
          disabled={!step(1)}
          onClick={step(1)}
        >
          <ChevronRight />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Close source" onClick={onClose}>
          <X />
        </Button>
      </div>
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-marigold text-sm font-medium">
            {citation.number}
          </span>
          <div className="min-w-0">
            <h2
              ref={heading}
              tabIndex={-1}
              className="text-lg leading-snug break-words outline-none"
            >
              {citation.source}
            </h2>
            <p className="text-sm text-muted-foreground">{describePosition(citation)}</p>
          </div>
        </div>
        <Passage text={citation.text} claim={claim} />
        {!claim && (
          <p className="text-sm text-muted-foreground">
            MindVault read this passage but did not cite it.
          </p>
        )}
        {citation.document_id && (
          <Button asChild variant="secondary" className="self-start">
            <Link
              href={`/library/${citation.document_id}${
                citation.chunk_index === null ? '' : `?passage=${citation.chunk_index}`
              }`}
            >
              Open in the document
            </Link>
          </Button>
        )}
      </div>
    </motion.aside>
  );
}
